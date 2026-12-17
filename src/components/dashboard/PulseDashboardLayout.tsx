import type * as React from "react";
import { PulseDashboardLayoutView, GymOwnerSidebarView, OwnerAccountItemView, MobileBrandButtonView, PulseDashboardHeaderView, HeaderCircleButtonView } from "./PulseDashboardLayout.presentation";
import { stylesStatic, createStyles, createHeaderStyles } from "./PulseDashboardLayout.styles";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControlProps,
  StyleProp,
  StyleSheet,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuthStore } from "../../store/useAuthStore";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, shadows, spacing, typography } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";
import { formatRole, initials } from "../../utils/formatters";
import { useLogout } from "../../hooks/useAuthActions";
import { requestLogoutConfirmation } from "../../utils/logoutConfirmation";
import { useNotificationDelivery } from "../../services/notificationDelivery";
import { notificationsApi } from "../../services/api/notifications";
import { membersApi } from "../../services/api/members";
import { Screen } from "../Screen";
import { useMyGym } from "../../hooks/useOperations";
import { showAlert } from "../../utils/appAlert";
import { memberInquiriesApi, usersApi } from "../../services/api/operations";

const shownPlatformPaymentAlerts = new Set<string>();

// Navigation screens remount when an owner chooses a section. Keep this UI
// preference outside an individual screen so the collapsed rail stays intact.
let gymOwnerWebMenuVisible = true;

export type PulseNavItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  route?: string;
  params?: Record<string, unknown>;
};

type PulseDashboardLayoutProps = {
  children: ReactNode;
  activeLabel?: string;
  navItems?: PulseNavItem[];
  roleLabel?: string;
  hideDefaultHeader?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshControl?: ReactElement<RefreshControlProps>;
  accountMenuRequest?: number;
  trainerSearchValue?: string;
  onTrainerSearchChange?: (value: string) => void;
};

type PulseDashboardHeaderProps = {
  title: string;
  subtitle: string;
  dateLabel?: string;
  onSearch?: () => void;
  onNotifications?: () => void;
  onMessages?: () => void;
  notificationBadge?: string;
};

const trainerNavItems: PulseNavItem[] = [
  {
    label: "Dashboard",
    icon: "grid-outline",
    route: "AppTabs",
    params: { screen: "Dashboard" },
  },
  { label: "Clients", icon: "people-outline", route: "MemberList" },
  { label: "Workouts", icon: "barbell-outline", route: "WorkoutPlans" },
  { label: "Diets", icon: "nutrition-outline", route: "DietPlans" },
  { label: "Attendance", icon: "calendar-outline", route: "Attendance" },
  { label: "Messages", icon: "chatbubbles-outline", route: "Notifications" },
  { label: "Account", icon: "person-circle-outline", route: "Profile" },
];

const ownerNavItems: PulseNavItem[] = [
  {
    label: "Dashboard",
    icon: "grid-outline",
    route: "AppTabs",
    params: { screen: "Dashboard" },
  },
  { label: "Members", icon: "people-outline", route: "MemberList" },
  { label: "Trainers", icon: "barbell-outline", route: "Trainers" },
  { label: "Staff", icon: "person-add-outline", route: "Staff" },
  { label: "Invitations", icon: "mail-outline", route: "Invitations" },
  { label: "Inquiries", icon: "chatbox-ellipses-outline", route: "Inquiries" },
  { label: "Attendance", icon: "calendar-outline", route: "Attendance" },
  { label: "Workouts", icon: "pulse-outline", route: "WorkoutPlans" },
  { label: "Nutrition", icon: "restaurant-outline", route: "DietPlans" },
  { label: "Payments", icon: "card-outline", route: "Payments" },
  { label: "Membership Plans", icon: "layers-outline", route: "MembershipPlans" },
  { label: "Reports", icon: "document-text-outline", route: "Reports" },
  { label: "Ratings & Feedback", icon: "star-outline", route: "RatingsFeedback" },
  { label: "Messages", icon: "mail-outline", route: "Notifications" },
  { label: "Account", icon: "person-circle-outline", route: "Profile" },
];

// Receptionists share the owner-panel layout, but should only see the modules
// used for front-desk operations. This limits the visible navigation only;
// route registration and permission/business rules remain unchanged.
const receptionistNavItems: PulseNavItem[] = ownerNavItems.filter(
  ({ label }) =>
    !["Staff", "Receptionists", "Workouts", "Nutrition", "Messages", "Reports"].includes(
      label,
    ),
);

function getNavItems(role?: string) {
  if (role === "receptionist") {
    return receptionistNavItems;
  }

  if (role === "gym_owner") {
    return ownerNavItems;
  }

  return trainerNavItems;
}

function firstName(name?: string | null) {
  const trimmed = name?.trim();
  if (!trimmed) {
    return "there";
  }

  return trimmed.split(/\s+/)[0];
}

export function getWelcomeTitle(name?: string | null) {
  return `Welcome back, ${firstName(name)}!`;
}

export function usePulseDashboardLayoutPresentation({
  children,
  activeLabel = "Dashboard",
  navItems,
  roleLabel,
  hideDefaultHeader = false,
  contentStyle,
  refreshControl,
  accountMenuRequest = 0,
  trainerSearchValue,
  onTrainerSearchChange,
}: PulseDashboardLayoutProps) {
  const navigation = useNavigation<any>();
  const { colors, isDark, toggleColorScheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const user = useAuthStore((state) => state.user);
  const isDesktop = width >= 1100;
  const sidebarItems = navItems ?? getNavItems(user?.role);
  const resolvedRoleLabel =
    roleLabel ?? (user?.role ? formatRole(user.role) : "Trainer");
  const isGymOwner = user?.role === "gym_owner";
  const isReceptionist = user?.role === "receptionist";
  const useWorkspaceShell = isGymOwner || isReceptionist;
  const workspaceMembersQuery = useQuery({
    queryKey: ["members", "dashboard"],
    queryFn: () => membersApi.list({ limit: 200 }),
    enabled: useWorkspaceShell && Boolean(user?.gym_id),
    staleTime: 60_000,
    retry: false,
  });
  const workspaceMembers = workspaceMembersQuery.data ?? [];
  const myGymQuery = useMyGym(Boolean(user?.gym_id));
  useEffect(() => {
    if (myGymQuery.data?.name && user?.gym_id === myGymQuery.data.id && user.gym_name !== myGymQuery.data.name) {
      useAuthStore.setState({ user: { ...user, gym_name: myGymQuery.data.name } });
    }
  }, [myGymQuery.data, user]);
  const savedGymName = myGymQuery.data?.name?.trim() || user?.gym_name?.trim() || "your gym";
  const paymentGraceEndsAt = myGymQuery.data?.settings?.payment_grace_ends_at;
  const isTrainer = user?.role === "trainer";
  const userName = user?.full_name?.trim() || "Account";
  const showTrainerSearch = Boolean(onTrainerSearchChange);
  const notificationQuery = useQuery({
    queryKey: ["notifications", "unread-count", user?.id, user?.gym_id, user?.role],
    queryFn: ({ signal }) => notificationsApi.unreadCount(signal),
    enabled: Boolean(user),
    staleTime: 60_000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
    retry: false,
  });
  const unreadNotificationCount = notificationQuery.data ?? 0;
  useNotificationDelivery(navigation, user?.id, unreadNotificationCount);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [localTrainerSearch, setLocalTrainerSearch] = useState("");
  const [webMenuVisible, setWebMenuVisibleState] = useState(
    () => gymOwnerWebMenuVisible,
  );
  const setWebMenuVisible = (visible: boolean) => {
    gymOwnerWebMenuVisible = visible;
    setWebMenuVisibleState(visible);
  };
  const logout = useLogout();
  const styles = useMemo(
    () => createStyles(colors, width, height, insets.bottom),
    [colors, width, height, insets.bottom],
  );
  const resolvedTrainerSearch = trainerSearchValue ?? localTrainerSearch;
  const setResolvedTrainerSearch =
    onTrainerSearchChange ?? setLocalTrainerSearch;
  const trainerDate = useMemo(
    () =>
      new Date().toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      }),
    [],
  );
  const ownerDate = useMemo(
    () =>
      new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      }),
    [],
  );

  useEffect(() => {
    if (accountMenuRequest > 0) setAccountMenuOpen(true);
  }, [accountMenuRequest]);

  useEffect(() => {
    if (!isGymOwner || !user?.id || !paymentGraceEndsAt) return;
    const deadline = Date.parse(String(paymentGraceEndsAt));
    if (!Number.isFinite(deadline)) return;
    const daysLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 86400000));
    const alertKey = `${user.id}:${paymentGraceEndsAt}`;
    let alreadyShown = shownPlatformPaymentAlerts.has(alertKey);
    try { alreadyShown ||= globalThis.sessionStorage?.getItem(`pulsefit:payment-alert:${alertKey}`) === "shown"; } catch { /* Storage can be unavailable in private browsing. */ }
    if (alreadyShown) return;
    shownPlatformPaymentAlerts.add(alertKey);
    try { globalThis.sessionStorage?.setItem(`pulsefit:payment-alert:${alertKey}`, "shown"); } catch { /* The in-memory guard still prevents duplicates. */ }
    const dayLabel = daysLeft === 1 ? "day" : "days";
    showAlert(
      "Platform payment due soon",
      `Your PulseFit platform payment is due in ${daysLeft} ${dayLabel}. Contact the developer to renew your plan and avoid interruption.`,
    );
  }, [isGymOwner, paymentGraceEndsAt, user?.id]);

  return { kind: "view1" as const, props: { hideDefaultHeader, paymentGraceEndsAt, savedGymName, styles, contentStyle, refreshControl, isDesktop, isTrainer, isGymOwner, isReceptionist, workspaceMembers, GymOwnerSidebar, activeLabel, navigation, colors, resolvedRoleLabel, sidebarItems, setAccountMenuOpen, userName, MobileBrandButton, firstName, ownerDate, unreadNotificationCount, showTrainerSearch, resolvedTrainerSearch, setResolvedTrainerSearch, trainerDate, children, accountMenuOpen, user, OwnerAccountItem, isDark, toggleColorScheme, logout, webMenuVisible, setWebMenuVisible } };
}

export function PulseDashboardLayout(...args: Parameters<typeof usePulseDashboardLayoutPresentation>): React.JSX.Element {
  return <PulseDashboardLayoutView model={usePulseDashboardLayoutPresentation(...args)} />;
}

export function useGymOwnerSidebarPresentation({
  activeLabel,
  onNavigate,
  styles,
  onCollapse,
}: {
  activeLabel: string;
  onNavigate: (route: string, params?: Record<string, unknown>) => void;
  styles: any;
  onCollapse?: () => void;
}) {
  const { colors } = useAppTheme();
  const user = useAuthStore((state) => state.user);
  const isGymOwner = user?.role === "gym_owner";
  const isReceptionist = user?.role === "receptionist";
  const userCountsQuery = useQuery({
    queryKey: ["users", "counts", "gym-admin-dashboard"],
    queryFn: () => usersApi.counts(),
    enabled: isGymOwner,
    retry: false,
    staleTime: 60000,
    refetchOnMount: false,
  });
  const userCounts = userCountsQuery.data ?? {
    total: 0,
    member: 0,
    trainer: 0,
    receptionist: 0,
  };
  const memberInquiryCountQuery = useQuery({
    queryKey: ["member-inquiries", "open-count", user?.gym_id],
    queryFn: memberInquiriesApi.count,
    enabled: isGymOwner && Boolean(user?.gym_id),
    retry: false,
    staleTime: 60_000,
    refetchOnMount: false,
  });
  return {
    kind: "view1" as const,
    props: {
      styles,
      colors,
      ownerNavItems: isReceptionist ? receptionistNavItems : ownerNavItems,
      workspaceSubtitle: isReceptionist ? "Reception Workspace" : "Gym Owner Workspace",
      showBadges: isGymOwner,
      activeLabel,
      onNavigate,
      userCounts,
      memberInquiryCount: memberInquiryCountQuery.data?.count ?? 0,
      onCollapse,
    },
  };
}

function GymOwnerSidebar(...args: Parameters<typeof useGymOwnerSidebarPresentation>): React.JSX.Element {
  return <GymOwnerSidebarView model={useGymOwnerSidebarPresentation(...args)} />;
}

export function useOwnerAccountItemPresentation({
  icon,
  label,
  onPress,
  styles,
  danger = false,
  disabled = false,
  trainer = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  styles: any;
  danger?: boolean;
  disabled?: boolean;
  trainer?: boolean;
}) {
  return { kind: "view1" as const, props: { disabled, onPress, styles, trainer, icon, danger, label } };
}

function OwnerAccountItem(...args: Parameters<typeof useOwnerAccountItemPresentation>): React.JSX.Element {
  return <OwnerAccountItemView model={useOwnerAccountItemPresentation(...args)} />;
}

export function useMobileBrandButtonPresentation({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();

  return { kind: "view1" as const, props: { label, onPress, stylesStatic, icon, colors } };
}

function MobileBrandButton(...args: Parameters<typeof useMobileBrandButtonPresentation>): React.JSX.Element {
  return <MobileBrandButtonView model={useMobileBrandButtonPresentation(...args)} />;
}



export function usePulseDashboardHeaderPresentation({
  title,
  subtitle,
  dateLabel,
  onSearch,
  onNotifications,
  onMessages,
  notificationBadge,
}: PulseDashboardHeaderProps) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = useMemo(
    () => createHeaderStyles(colors, width),
    [colors, width],
  );
  const headerUser = useAuthStore((state) => state.user);
  const unread = useQuery({ queryKey: ["notifications", "unread-count", headerUser?.id, headerUser?.gym_id, headerUser?.role], queryFn: ({ signal }) => notificationsApi.unreadCount(signal), enabled: Boolean(headerUser) && Boolean(onNotifications), staleTime: 60_000, refetchOnMount: false, refetchOnWindowFocus: false, refetchInterval: 60000, refetchIntervalInBackground: false });
  const resolvedBadge = notificationBadge ?? (unread.data ? (unread.data >= 10 ? "10+" : String(unread.data)) : undefined);
  const resolvedDate =
    dateLabel ??
    new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date());

  return { kind: "view1" as const, props: { styles, title, subtitle, colors, resolvedDate, onSearch, HeaderCircleButton, onNotifications, notificationBadge: resolvedBadge, onMessages } };
}

export function PulseDashboardHeader(...args: Parameters<typeof usePulseDashboardHeaderPresentation>): React.JSX.Element {
  return <PulseDashboardHeaderView model={usePulseDashboardHeaderPresentation(...args)} />;
}

export function useHeaderCircleButtonPresentation({
  icon,
  badge,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  badge?: string;
  onPress?: () => void;
}) {
  const { colors } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = useMemo(
    () => createHeaderStyles(colors, width),
    [colors, width],
  );

  return { kind: "view1" as const, props: { onPress, styles, icon, colors, badge } };
}

function HeaderCircleButton(...args: Parameters<typeof useHeaderCircleButtonPresentation>): React.JSX.Element {
  return <HeaderCircleButtonView model={useHeaderCircleButtonPresentation(...args)} />;
}




