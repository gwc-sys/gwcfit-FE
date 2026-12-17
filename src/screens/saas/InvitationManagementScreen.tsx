import type * as React from "react";
import { InvitationManagementScreenView, InvitationRowView, InviteStatView } from "./InvitationManagementScreen.presentation";
import { createStyles } from "./InvitationManagementScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";

import { invitationApi } from "../../services/api/invitations";
import {
  existingMemberOnboardingApi,
  type ExistingMemberInviteResponse,
} from "../../services/api/existingMemberOnboarding";
import { memberInquiriesApi } from "../../services/api/operations";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import type { Invitation, RoleName } from "../../types/saas";
import {
  buildInvitationReferenceCode,
  buildInvitationShareUrl,
  formatInvitationRecipient,
  getRememberedInvitationToken,
  isValidPhoneInput,
  normalizePhoneKey,
  parseBulkMemberLines,
  parseBulkPhoneInput,
  rememberInvitationToken,
  type BulkMemberDraft,
} from "../../utils/invitationLinkCache";

const gymRoles: Array<Exclude<RoleName, "super_admin" | "gym_owner">> = ["member", "trainer", "receptionist"];
const labels: Record<string, string> = {
  gym_owner: "Gym owner",
  member: "Member",
  trainer: "Trainer",
  receptionist: "Receptionist",
};

export function useInvitationManagementScreenPresentation() {
  const { colors } = useAppTheme();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const historyInputRef = useRef<any>(null);
  const styles = useMemo(() => createStyles(colors), [colors]);
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const canUseMemberOnboardingInvite = user?.role === "gym_owner" || user?.role === "receptionist";
  const roles = gymRoles;
  const routeParams = (route?.params ?? {}) as {
    prefillPhone?: string;
    prefillName?: string;
    prefillEmail?: string;
    prefillInquiryId?: string;
    prefillMode?: string;
    prefillNonce?: number;
  };
  const [role, setRole] = useState<Exclude<RoleName, "super_admin" | "gym_owner">>(roles[0]);
  const [email, setEmail] = useState(routeParams.prefillEmail ?? "");
  const [hours, setHours] = useState("168");
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [createdInviteUrl, setCreatedInviteUrl] = useState<string | null>(null);
  const [createdInvitationId, setCreatedInvitationId] = useState<string | null>(null);
  const [createdRecipientLabel, setCreatedRecipientLabel] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | "active" | "used" | "revoked" | "expired">("all");
  const [tokenVersion, setTokenVersion] = useState(0);

  // Existing member onboarding state (auto-filled when redirected from an Inquiry)
  const [existingPhone, setExistingPhone] = useState(routeParams.prefillPhone ?? "");
  const [existingName, setExistingName] = useState(routeParams.prefillName ?? "");
  const [prefillInquiryContext, setPrefillInquiryContext] = useState<{
    inquiryId?: string;
    name?: string;
    phone?: string;
  } | null>(
    routeParams.prefillPhone || routeParams.prefillName || routeParams.prefillInquiryId
      ? {
          inquiryId: routeParams.prefillInquiryId,
          name: routeParams.prefillName,
          phone: routeParams.prefillPhone,
        }
      : null,
  );
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [bulkMode, setBulkMode] = useState(false);

  useEffect(() => {
    if (routeParams.prefillPhone || routeParams.prefillName || routeParams.prefillInquiryId) {
      setRole("member");
      setBulkMode(false);
      if (routeParams.prefillPhone !== undefined) setExistingPhone(routeParams.prefillPhone);
      if (routeParams.prefillName !== undefined) setExistingName(routeParams.prefillName);
      if (routeParams.prefillEmail !== undefined) setEmail(routeParams.prefillEmail);
      setCreatedToken(null);
      setCreatedInviteUrl(null);
      setCreatedInvitationId(null);
      setPrefillInquiryContext({
        inquiryId: routeParams.prefillInquiryId,
        name: routeParams.prefillName,
        phone: routeParams.prefillPhone,
      });
    }
  }, [
    routeParams.prefillPhone,
    routeParams.prefillName,
    routeParams.prefillEmail,
    routeParams.prefillInquiryId,
    routeParams.prefillNonce,
  ]);
  const [bulkPhones, setBulkPhones] = useState("");
  const [bulkDraftPhone, setBulkDraftPhone] = useState("");
  const [bulkDraftName, setBulkDraftName] = useState("");
  const [bulkMembers, setBulkMembers] = useState<BulkMemberDraft[]>([]);
  const [bulkDraftError, setBulkDraftError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<ExistingMemberInviteResponse[] | null>(null);

  const parsedBulkPhones = useMemo(() => {
    if (bulkMembers.length > 0) return bulkMembers.map((m) => m.phone);
    return parseBulkPhoneInput(bulkPhones);
  }, [bulkMembers, bulkPhones]);

  const addBulkMember = () => {
    const cleanPhone = bulkDraftPhone.trim();
    const cleanName = bulkDraftName.trim();
    if (!cleanPhone) {
      setBulkDraftError("Please enter a member mobile number.");
      return;
    }
    if (!isValidPhoneInput(cleanPhone)) {
      setBulkDraftError("Enter a valid mobile number (at least 7 digits).");
      return;
    }
    const key = normalizePhoneKey(cleanPhone);
    if (bulkMembers.some((m) => normalizePhoneKey(m.phone) === key)) {
      setBulkDraftError("This mobile number is already in the list.");
      return;
    }
    setBulkDraftError(null);
    setBulkMembers((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        phone: cleanPhone,
        invited_name: cleanName || undefined,
      },
    ]);
    setBulkDraftPhone("");
    setBulkDraftName("");
  };

  const removeBulkMember = (id: string) => {
    setBulkMembers((prev) => prev.filter((m) => m.id !== id));
    setBulkDraftError(null);
  };

  const clearBulkMembers = () => {
    setBulkMembers([]);
    setBulkPhones("");
    setBulkDraftError(null);
  };

  const importBulkText = () => {
    const entries = parseBulkMemberLines(bulkPhones);
    if (entries.length === 0) {
      setBulkDraftError("No valid phone numbers found. Use one per line (e.g. Aarav Sharma, +91 98765 11111).");
      return;
    }
    setBulkDraftError(null);
    setBulkMembers((prev) => {
      const existingKeys = new Set(prev.map((m) => normalizePhoneKey(m.phone)));
      const additions: BulkMemberDraft[] = [];
      for (const entry of entries) {
        const key = normalizePhoneKey(entry.phone);
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          additions.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${additions.length}`,
            phone: entry.phone,
            invited_name: entry.invited_name,
          });
        }
      }
      return [...prev, ...additions];
    });
    setBulkPhones("");
  };

  const invitations = useQuery({ queryKey: ["invitations"], queryFn: invitationApi.list });

  const createExistingMember = useMutation({
    mutationFn: existingMemberOnboardingApi.createInvite,
    onSuccess: (created) => {
      const saved = rememberInvitationToken({
        invitationId: created.id,
        token: created.token,
        inviteUrl: created.invite_url,
        userId: user?.id,
        gymId: user?.gym_id,
      });
      setTokenVersion((v) => v + 1);
      setCreatedToken(saved.token);
      setCreatedInviteUrl(saved.inviteUrl);
      setCreatedInvitationId(created.id);
      const labelName = created.invited_name || existingName.trim();
      const labelPhone = created.phone || existingPhone.trim();
      setCreatedRecipientLabel(
        labelName && labelPhone ? `${labelName} • ${labelPhone}` : labelName || labelPhone || null,
      );
      if (prefillInquiryContext?.inquiryId) {
        void memberInquiriesApi
          .update(prefillInquiryContext.inquiryId, { status: "contacted" })
          .catch(() => undefined);
      }
      setPrefillInquiryContext(null);
      setExistingPhone("");
      setExistingName("");
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["member-inquiries"] });
      void queryClient.invalidateQueries({ queryKey: ["existing-member-claims"] });
    },
  });

  const bulkCreateExistingMembers = useMutation({
    mutationFn: (entries: Array<{ phone: string; invited_name?: string }>) => {
      const expiresHours = Math.min(720, Math.max(1, Number(hours) || 168));
      return existingMemberOnboardingApi.bulkCreateInvites({
        invites: entries.map((entry) => ({
          phone: entry.phone.trim(),
          invited_name: entry.invited_name?.trim() || undefined,
          expires_in_hours: expiresHours,
        })),
        expires_in_hours: expiresHours,
      });
    },
    onSuccess: (list) => {
      for (const item of list) {
        if (item.id && item.token) {
          rememberInvitationToken({
            invitationId: item.id,
            token: item.token,
            inviteUrl: item.invite_url,
            userId: user?.id,
            gymId: user?.gym_id,
          });
        }
      }
      setTokenVersion((v) => v + 1);
      setBulkResults(list);
      setBulkPhones("");
      setBulkMembers([]);
      setBulkDraftPhone("");
      setBulkDraftName("");
      setBulkDraftError(null);
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["member-inquiries"] });
      void queryClient.invalidateQueries({ queryKey: ["existing-member-claims"] });
    },
  });

  const createInvitation = useMutation({
    mutationFn: invitationApi.create,
    onSuccess: (created) => {
      const saved = rememberInvitationToken({
        invitationId: created.id,
        token: created.token,
        userId: user?.id,
        gymId: user?.gym_id,
      });
      setTokenVersion((v) => v + 1);
      setCreatedToken(saved.token);
      setCreatedInviteUrl(saved.inviteUrl);
      setCreatedInvitationId(created.id);
      setEmail("");
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
      void queryClient.invalidateQueries({ queryKey: ["member-inquiries"] });
    },
  });

  const revokeInvitation = useMutation({
    mutationFn: invitationApi.revoke,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["invitations"] });
    },
  });

  const issue = () => {
    const expires = Number(hours);
    if (!Number.isInteger(expires) || expires < 1 || expires > 720) return;
    setCreatedToken(null);
    setCreatedInviteUrl(null);
    setBulkResults(null);

    if (role === "member" && canUseMemberOnboardingInvite) {
      if (bulkMode) {
        const entries: Array<{ phone: string; invited_name?: string }> = bulkMembers.map((m) => ({
          phone: m.phone,
          invited_name: m.invited_name,
        }));
        const existingKeys = new Set(entries.map((e) => normalizePhoneKey(e.phone)));

        // If the owner typed a member in the quick-add fields without pressing Add, include it cleanly.
        const pendingPhone = bulkDraftPhone.trim();
        if (pendingPhone && isValidPhoneInput(pendingPhone)) {
          const key = normalizePhoneKey(pendingPhone);
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            entries.push({
              phone: pendingPhone,
              invited_name: bulkDraftName.trim() || undefined,
            });
          }
        }

        // Also include any pasted lines not yet imported.
        for (const pasted of parseBulkMemberLines(bulkPhones)) {
          const key = normalizePhoneKey(pasted.phone);
          if (!existingKeys.has(key)) {
            existingKeys.add(key);
            entries.push(pasted);
          }
        }

        if (entries.length > 0) {
          bulkCreateExistingMembers.mutate(entries);
        } else {
          setBulkDraftError("Add at least one valid member mobile number.");
        }
        return;
      }
      if (!existingPhone.trim()) return;
      createExistingMember.mutate({
        phone: existingPhone.trim(),
        invited_name: existingName.trim() || undefined,
        existing_member_id: selectedMemberId || undefined,
        expires_in_hours: expires,
      });
      return;
    }

    createInvitation.mutate({ role, email: email || undefined, expires_in_hours: expires });
  };

  const resolveInviteCredentials = (invite: Invitation) => {
    void tokenVersion;
    const remembered = getRememberedInvitationToken({
      invitationId: invite.id,
      userId: user?.id,
      gymId: user?.gym_id,
    });
    const rawToken = invite.token?.trim() || remembered?.token || null;
    const shareUrl = rawToken
      ? remembered?.inviteUrl || buildInvitationShareUrl(rawToken)
      : null;
    return {
      code: rawToken,
      shareUrl,
      isLiveToken: Boolean(rawToken),
      referenceCode: buildInvitationReferenceCode(invite),
    };
  };

  const openInviteInMemberClaims = (invite: Invitation) => {
    if (invite.status !== "active") {
      navigation.navigate("MemberClaims");
      return;
    }
    const creds = resolveInviteCredentials(invite);
    const recipient = formatInvitationRecipient(invite);
    navigation.navigate("MemberClaims", {
      invitationId: invite.id,
      token: creds.code ?? undefined,
      inviteUrl: creds.shareUrl ?? undefined,
      recipientLabel: recipient.secondary
        ? `${recipient.primary} • ${recipient.secondary}`
        : recipient.primary,
    });
  };

  const history = (invitations.data ?? []).filter((invite) => {
    const recipient = formatInvitationRecipient(invite);
    const haystack = [
      labels[invite.role] ?? invite.role,
      recipient.primary,
      recipient.secondary ?? "",
      invite.email ?? "",
      invite.phone ?? "",
      invite.invited_name ?? "",
      invite.gym_name ?? "gym",
      invite.status,
    ]
      .join(" ")
      .toLowerCase();
    return (
      (historyFilter === "all" || invite.status === historyFilter) &&
      haystack.includes(historySearch.trim().toLowerCase())
    );
  });
  const activeCount = (invitations.data ?? []).filter((invite) => invite.status === "active").length;
  const revokedCount = (invitations.data ?? []).filter((invite) => invite.status === "revoked").length;
  const usedCount = (invitations.data ?? []).filter((invite) => invite.status === "used").length;

  return {
    kind: "view1" as const,
    props: {
      styles,
      user,
      canUseMemberOnboardingInvite,
      historyInputRef,
      navigation,
      InviteStat,
      invitations,
      colors,
      historyFilter,
      setHistoryFilter,
      activeCount,
      usedCount,
      revokedCount,
      hours,
      roles,
      setRole,
      role,
      labels,
      email,
      setEmail,
      setHours,
      createInvitation,
      issue,
      createdToken,
      createdInviteUrl,
      createdInvitationId,
      createdRecipientLabel,
      prefillInquiryContext,
      clearPrefillInquiryContext: () => setPrefillInquiryContext(null),
      historySearch,
      setHistorySearch,
      revokeInvitation,
      history,
      InvitationRow,
      existingPhone,
      setExistingPhone,
      existingName,
      setExistingName,
      selectedMemberId,
      setSelectedMemberId,
      bulkMode,
      setBulkMode,
      bulkPhones,
      setBulkPhones,
      bulkDraftPhone,
      setBulkDraftPhone,
      bulkDraftName,
      setBulkDraftName,
      bulkMembers,
      bulkDraftError,
      addBulkMember,
      removeBulkMember,
      clearBulkMembers,
      importBulkText,
      parsedBulkPhones,
      bulkResults,
      createExistingMember,
      bulkCreateExistingMembers,
      openInviteInMemberClaims,
      resolveInviteCredentials,
    },
  };
}

export function InvitationManagementScreen(...args: Parameters<typeof useInvitationManagementScreenPresentation>): React.JSX.Element {
  return <InvitationManagementScreenView model={useInvitationManagementScreenPresentation(...args)} />;
}

export function useInvitationRowPresentation({
  invite,
  styles,
  onRevoke,
  onSelect,
}: {
  invite: Invitation;
  styles: ReturnType<typeof createStyles>;
  onRevoke: () => void;
  onSelect?: () => void;
}) {
  return { kind: "view1" as const, props: { styles, labels, invite, onRevoke, onSelect } };
}

function InvitationRow(...args: Parameters<typeof useInvitationRowPresentation>): React.JSX.Element {
  return <InvitationRowView model={useInvitationRowPresentation(...args)} />;
}

export function useInviteStatPresentation({ icon, label, value, color, styles, active, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; color: string; styles: ReturnType<typeof createStyles>; active: boolean; onPress: () => void }) {
  return { kind: "view1" as const, props: { onPress, styles, active, color, icon, label, value } };
}

function InviteStat(...args: Parameters<typeof useInviteStatPresentation>): React.JSX.Element {
  return <InviteStatView model={useInviteStatPresentation(...args)} />;
}
