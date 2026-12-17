import type * as React from "react";
import { MemberListScreenView, MemberRowView, MemberStatView } from "./MemberListScreen.presentation";
import { createStyles } from "./MemberListScreen.styles";
import { showAlert } from "../../utils/appAlert";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { useWindowDimensions } from "react-native";

import { useDeleteMember, useMembers } from "../../hooks/useRbac";
import { existingMemberOnboardingApi } from "../../services/api/existingMemberOnboarding";
import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import type { Member } from "../../types/saas";
import { getMembershipState } from "../../utils/formatters";

type SortDirection = "az" | "za";
type MemberFilter = "all" | "active" | "inactive" | "expired" | "frozen";

export function useMemberListScreenPresentation() {
  const navigation = useNavigation<any>();
  const { width } = useWindowDimensions();
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const compact = width < 520;
  const hasPermission = useAuthStore((state) => state.hasPermission);
  const isTrainer = useAuthStore((state) => state.user?.role === "trainer");
  const canManageMembers = hasPermission("manage_members");
  const canViewMembers = isTrainer || canManageMembers;
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [sortDirection, setSortDirection] = useState<SortDirection>("az");
  const [memberFilter, setMemberFilter] = useState<MemberFilter>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const deferredSearch = useDeferredValue(search.trim());
  const membersQuery = useMembers(
    {
      q: deferredSearch || undefined,
      skip: page * 50,
      limit: 50,
    },
    canViewMembers,
  );
  const deleteMember = useDeleteMember();
  const pendingClaimsQuery = useQuery({
    queryKey: ["existing-member-claims", "pending_review"],
    queryFn: () => existingMemberOnboardingApi.listClaims("pending_review"),
    enabled: canManageMembers,
  });
  const pendingClaimsCount = (pendingClaimsQuery.data ?? []).length;

  const members = useMemo(() => {
    const list = membersQuery.data ?? [];
    return [...list].sort((left, right) => {
      const comparison = `${left.first_name} ${left.last_name}`.localeCompare(
        `${right.first_name} ${right.last_name}`,
      );
      return sortDirection === "az" ? comparison : -comparison;
    });
  }, [membersQuery.data, sortDirection]);
  const visibleMembers = useMemo(() => {
    if (memberFilter === "all") return members;
    return members.filter((member) => {
      const status = member.status.toLowerCase();
      if (memberFilter === "expired") {
        return getMembershipState(member.membership_ends_at).tone === "danger";
      }
      return status === memberFilter;
    });
  }, [memberFilter, members]);
  const activeCount = (membersQuery.data ?? []).filter(
    (member) => member.status.toLowerCase() === "active",
  ).length;
  const inactiveCount = (membersQuery.data ?? []).filter(
    (member) => member.status.toLowerCase() === "inactive",
  ).length;
  const frozenCount = (membersQuery.data ?? []).filter(
    (member) => member.status.toLowerCase() === "frozen",
  ).length;
  const expiredCount = (membersQuery.data ?? []).filter(
    (member) => getMembershipState(member.membership_ends_at).tone === "danger",
  ).length;
  const newThisMonthCount = (membersQuery.data ?? []).filter((member) => {
    const joined = new Date(member.joined_at);
    const now = new Date();
    return joined.getMonth() === now.getMonth() && joined.getFullYear() === now.getFullYear();
  }).length;

  if (!canViewMembers) {
    return { kind: "view1" as const, props: {} };
  }

  const confirmDelete = (member: Member) => {
    showAlert(
      "Deactivate member",
      `${member.first_name} ${member.last_name}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Deactivate",
          style: "destructive",
          onPress: () => {
            setNotice(null);
            deleteMember.mutate(member.id, {
              onSuccess: (response) => setNotice(response.message),
            });
          },
        },
      ],
    );
  };

  return {
    kind: "view3" as const,
    props: {
      styles,
      compact,
      membersQuery,
      isTrainer,
      colors,
      setSearch,
      setPage,
      search,
      setMemberFilter,
      memberFilter,
      canManageMembers,
      navigation,
      MemberStat,
      activeCount,
      inactiveCount,
      frozenCount,
      newThisMonthCount,
      expiredCount,
      setSortDirection,
      sortDirection,
      notice,
      deleteMember,
      visibleMembers,
      MemberRow,
      confirmDelete,
      page,
      pendingClaimsCount,
    },
  };
}

export function MemberListScreen(
  ...args: Parameters<typeof useMemberListScreenPresentation>
): React.JSX.Element {
  return <MemberListScreenView model={useMemberListScreenPresentation(...args)} />;
}

type MemberRowProps = {
  member: Member;
  compact?: boolean;
  isDeleting: boolean;
  onView: () => void;
  onPass?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
};

export function useMemberRowPresentation({
  member,
  compact = false,
  isDeleting,
  onView,
  onPass,
  onEdit,
  onDelete,
}: MemberRowProps) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const fullName = `${member.first_name} ${member.last_name}`;
  const membership = getMembershipState(member.membership_ends_at);

  return {
    kind: "view1" as const,
    props: {
      styles,
      fullName,
      onView,
      onPass,
      member,
      membership,
      colors,
      onEdit,
      onDelete,
      isDeleting,
      compact,
    },
  };
}

function MemberRow(...args: Parameters<typeof useMemberRowPresentation>): React.JSX.Element {
  return <MemberRowView model={useMemberRowPresentation(...args)} />;
}

export function useMemberStatPresentation({
  icon,
  label,
  value,
  tone,
  styles,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tone: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return { kind: "view1" as const, props: { styles, tone, icon, label, value } };
}

function MemberStat(...args: Parameters<typeof useMemberStatPresentation>): React.JSX.Element {
  return <MemberStatView model={useMemberStatPresentation(...args)} />;
}
