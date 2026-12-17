import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useReducedMotion } from "react-native-reanimated";
import { useState, type ReactNode } from "react";
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import Svg, { Path, Rect, Circle, Polygon, Polyline, Line } from "react-native-svg";
import { initials } from "../../../utils/formatters";
import { requestLogoutConfirmation } from "../../../utils/logoutConfirmation";
import { Screen } from "../components/Screen";
import { AppLogo } from "../../../components/AppLogo";
import {
  BellSvg,
  ClockSvg,
  SearchSvg,
  SunSvg,
} from "../../../components/icons/PulseSvgIcons";
import type * as React from "react";
import type { usePulseDashboardLayoutPresentation, useGymOwnerSidebarPresentation, useOwnerAccountItemPresentation, useMobileBrandButtonPresentation, usePulseDashboardHeaderPresentation, useHeaderCircleButtonPresentation } from "../../../components/dashboard/PulseDashboardLayout";

// --- Vector SVGs for the Collapsed Navigation Rail matching reference images ---

function CollapsedRailIcon({ label, color }: { label: string; color: string }) {
  switch (label) {
    case "Dashboard":
    case "Overview":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Line x1="4" y1="20" x2="4" y2="14" />
          <Line x1="9" y1="20" x2="9" y2="5" />
          <Line x1="14" y1="20" x2="14" y2="11" />
          <Line x1="19" y1="20" x2="19" y2="7" />
        </Svg>
      );
    case "Members":
      return (
        <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <Circle cx="9" cy="7" r="4" />
          <Path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <Path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </Svg>
      );
    case "Trainers":
      return (
        <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M6 5v14" />
          <Path d="M18 5v14" />
          <Path d="M2 9v6" />
          <Path d="M22 9v6" />
          <Line x1="6" y1="12" x2="18" y2="12" />
        </Svg>
      );
    case "Receptionists":
    case "Staff":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </Svg>
      );
    case "Invitations":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M19 21v-2a4 4 0 0 0-4-4h-4a4 4 0 0 0-4 4v2" />
          <Circle cx="13" cy="7" r="4" />
          <Line x1="3" y1="11" x2="7" y2="11" />
          <Line x1="5" y1="9" x2="5" y2="13" />
        </Svg>
      );
    case "Inquiries":
      return <Ionicons name="chatbox-ellipses-outline" size={20} color={color} />;
    case "Attendance":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Rect x="3" y="4" width="18" height="18" rx="3" />
          <Line x1="16" y1="2" x2="16" y2="6" />
          <Line x1="8" y1="2" x2="8" y2="6" />
          <Line x1="3" y1="10" x2="21" y2="10" />
          <Circle cx="8" cy="14" r="0.8" fill={color} />
          <Circle cx="12" cy="14" r="0.8" fill={color} />
          <Circle cx="16" cy="14" r="0.8" fill={color} />
          <Circle cx="8" cy="18" r="0.8" fill={color} />
          <Circle cx="12" cy="18" r="0.8" fill={color} />
          <Circle cx="16" cy="18" r="0.8" fill={color} />
        </Svg>
      );
    case "Workouts":
      return (
        <Svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M2 13h4l2.5-6 4 13 3-9 2.5 4h2" />
          <Circle cx="21" cy="13" r="1.5" fill={color} />
        </Svg>
      );
    case "Nutrition":
    case "Diets":
      return (
        <Ionicons name="restaurant-outline" size={20} color={color} />
      );
    case "Payments":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Rect x="2" y="5" width="20" height="14" rx="3" />
          <Rect x="5" y="8" width="4" height="3" rx="0.5" fill={color} />
        </Svg>
      );
    case "Membership Plans":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Polygon points="12 2 2 7 12 12 22 7 12 2" />
          <Path d="M2 12l10 5 10-5" />
          <Path d="M2 17l10 5 10-5" />
        </Svg>
      );
    case "Reports":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <Polyline points="14 2 14 8 20 8" />
          <Line x1="16" y1="13" x2="8" y2="13" />
          <Line x1="16" y1="17" x2="8" y2="17" />
        </Svg>
      );
    case "Ratings & Feedback":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
        </Svg>
      );
    case "Settings":
      return (
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          <Circle cx="12" cy="12" r="3" />
          <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </Svg>
      );
    case "Account":
      return <Ionicons name="person-circle-outline" size={21} color={color} />;
    default:
      return <Ionicons name="ellipse-outline" size={18} color={color} />;
  }
}

const ownerCollapsedNavItems = [
  { label: "Dashboard", route: "AppTabs", params: { screen: "Dashboard" } },
  { label: "Members", route: "MemberList" },
  { label: "Trainers", route: "Trainers" },
  { label: "Staff", route: "Staff" },
  { label: "Invitations", route: "Invitations" },
  { label: "Inquiries", route: "Inquiries" },
  { label: "Attendance", route: "Attendance" },
  { label: "Workouts", route: "WorkoutPlans" },
  { label: "Nutrition", route: "DietPlans" },
  { label: "Payments", route: "Payments" },
  { label: "Membership Plans", route: "MembershipPlans" },
  { label: "Reports", route: "Reports" },
  { label: "Ratings & Feedback", route: "RatingsFeedback" },
  { label: "Settings", route: "Settings" },
  { label: "Account", route: "Settings" },
];

export function PulseDashboardLayoutView({ model }: { model: ReturnType<typeof usePulseDashboardLayoutPresentation> }): React.ReactNode {
  const reduceMotion = useReducedMotion();
  const [mobileMenuVisible, setMobileMenuVisible] = useState(false);
  const [hoveredRailItem, setHoveredRailItem] = useState<string | null>(null);
  const [headerMemberSearch, setHeaderMemberSearch] = useState("");
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { paymentGraceEndsAt, savedGymName, styles, contentStyle, refreshControl, isDesktop, isTrainer, isGymOwner, isReceptionist, workspaceMembers = [], GymOwnerSidebar, activeLabel, navigation, colors, resolvedRoleLabel, sidebarItems, setAccountMenuOpen, userName, MobileBrandButton, firstName, unreadNotificationCount, showTrainerSearch, resolvedTrainerSearch, setResolvedTrainerSearch, trainerDate, children, accountMenuOpen, user, OwnerAccountItem, isDark, toggleColorScheme, logout, webMenuVisible, setWebMenuVisible } = model.props;
      const useWorkspaceShell = Boolean(isGymOwner || isReceptionist);
      const visibleCollapsedNavItems = isReceptionist
        ? ownerCollapsedNavItems.filter((item) =>
            sidebarItems.some((s: any) => s.label === item.label),
          )
        : ownerCollapsedNavItems;
      const normalizedHeaderQuery = headerMemberSearch.trim().toLowerCase();
      const headerSearchResults = normalizedHeaderQuery
        ? workspaceMembers
            .filter((member: any) => {
              const fullName = `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim().toLowerCase();
              const code = String(member.member_code ?? "").toLowerCase();
              const email = String(member.email ?? "").toLowerCase();
              const phone = String(member.phone ?? "").toLowerCase();
              const plan = String(member.membership_plan_name ?? "").toLowerCase();
              const trainer = String(member.trainer_name ?? "").toLowerCase();
              return (
                fullName.includes(normalizedHeaderQuery) ||
                code.includes(normalizedHeaderQuery) ||
                email.includes(normalizedHeaderQuery) ||
                phone.includes(normalizedHeaderQuery) ||
                plan.includes(normalizedHeaderQuery) ||
                trainer.includes(normalizedHeaderQuery)
              );
            })
            .slice(0, 8)
        : [];
      const openSearchedMember = (memberId: string) => {
        setHeaderMemberSearch("");
        navigation.navigate("MemberProfile", { memberId });
      };
      return ((
    <Screen
      // Desktop uses the main panel as its only scroller. This keeps the
      // navigation outside the scrolling document so it never moves.
      scroll={!isDesktop}
      noPadding
      maxWidth="none"
      style={[styles.root, useWorkspaceShell && { backgroundColor: colors.background }]}
      contentContainerStyle={[
        styles.scrollContent,
        contentStyle,
        isDesktop && { flex: 1, minHeight: 0, paddingBottom: 0 },
        useWorkspaceShell && { backgroundColor: colors.background, paddingBottom: 0 },
      ]}
      refreshControl={refreshControl}
    >
      <View
        style={[
          styles.shell,
          isDesktop ? styles.shellDesktop : styles.shellMobile,
        ]}
      >
        {isDesktop ? (
          useWorkspaceShell && webMenuVisible ? (
            <View
              style={[
                styles.sidebar,
                styles.ownerSidebar,
                {
                  position: "fixed" as any,
                  left: 0,
                  top: 0,
                  bottom: 0,
                  height: Platform.OS === "web" ? ("100vh" as any) : undefined,
                  maxHeight: Platform.OS === "web" ? ("100vh" as any) : undefined,
                  zIndex: 100,
                  overflow: "hidden",
                },
              ]}
            >
              <GymOwnerSidebar
                activeLabel={activeLabel}
                onNavigate={(route, params) =>
                  navigation.navigate(route, params)
                }
                styles={styles}
                onCollapse={() => setWebMenuVisible(false)}
              />
            </View>
          ) : (
          <ScrollView
            scrollEnabled
            style={[
              styles.sidebar,
              isTrainer && styles.trainerSidebar,
              useWorkspaceShell && styles.ownerSidebar,
              Platform.OS === "web" && ({ overflowY: "auto", overflowX: "hidden" } as any),
              useWorkspaceShell && {
                // Keep the workspace navigation available while the dashboard content scrolls.
                position: "fixed" as any,
                left: 0,
                top: 0,
                bottom: 0,
                height: Platform.OS === "web" ? ("100vh" as any) : undefined,
                maxHeight: Platform.OS === "web" ? ("100vh" as any) : undefined,
                zIndex: 100,
              },
              !webMenuVisible && {
                width: 80,
                minWidth: 80,
                flexBasis: 80,
                padding: 0,
                alignSelf: "flex-start",
                position: useWorkspaceShell && Platform.OS === "web"
                  ? ("fixed" as any)
                  : Platform.OS === "web"
                    ? ("sticky" as any)
                    : "relative",
                left: useWorkspaceShell ? 0 : undefined,
                bottom: useWorkspaceShell ? 0 : undefined,
                top: 0,
                height: Platform.OS === "web" ? ("100vh" as any) : undefined,
                maxHeight: Platform.OS === "web" ? ("100vh" as any) : undefined,
              }
            ]}
            contentContainerStyle={
              !webMenuVisible
                ? [styles.sidebarContent, { alignItems: "stretch", paddingHorizontal: 0, paddingTop: 12, paddingBottom: 24, backgroundColor: colors.surface, minHeight: "100%" }]
                : useWorkspaceShell
                ? styles.ownerSidebarContent
                : [
                    styles.sidebarContent,
                    isTrainer && styles.trainerSidebarContent,
                  ]
            }
            showsVerticalScrollIndicator
          >
            {useWorkspaceShell && !webMenuVisible ? (
              <View style={{ width: "100%", alignItems: "stretch", minHeight: "100%" }}>
                {/* Top Brand Logo - clicking expands the sidebar */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Expand navigation menu"
                  onPress={() => setWebMenuVisible(true)}
                  style={({ pressed }) => [
                    {
                      alignItems: "center",
                      justifyContent: "center",
                      paddingTop: 8,
                      paddingBottom: 14,
                    },
                    pressed && { opacity: 0.82 },
                  ]}
                >
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 14,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: colors.primarySoft,
                    }}
                  >
                    <AppLogo size={34} chromeless />
                  </View>
                </Pressable>

                {/* Navigation Rail Items */}
                <View style={{ width: "100%", gap: 3, alignItems: "stretch" }}>
                  {visibleCollapsedNavItems.map((item) => {
                    const isActive =
                      item.label === activeLabel ||
                      (item.label === "Staff" && (activeLabel === "Staff" || activeLabel === "Receptionists")) ||
                      (item.label === "Nutrition" && (activeLabel === "Diets" || activeLabel === "Nutrition")) ||
                      (item.label === "Membership Plans" && (activeLabel === "Membership plans" || activeLabel === "Membership Plans"));

                    const isHovered = hoveredRailItem === item.label;
                    const resolvedRoute = isReceptionist && item.label === "Account" ? "Profile" : item.route;

                    return (
                      <Pressable
                        key={item.label}
                        accessibilityRole="button"
                        accessibilityLabel={item.label}
                        accessibilityState={{ selected: isActive }}
                        onHoverIn={() => setHoveredRailItem(item.label)}
                        onHoverOut={() => setHoveredRailItem((prev) => (prev === item.label ? null : prev))}
                        onPress={() =>
                          resolvedRoute &&
                          navigation.navigate(
                            resolvedRoute,
                            item.label === "Dashboard"
                              ? { screen: "Dashboard" }
                              : item.params,
                          )
                        }
                        style={({ pressed }) => [
                          {
                            width: "100%",
                            height: 48,
                            flexDirection: "row",
                            alignItems: "center",
                            cursor: "pointer" as any,
                          },
                          pressed && { opacity: 0.8 },
                        ]}
                      >
                        {isActive ? (
                          <View
                            style={{
                              width: 48,
                              height: 48,
                              borderRadius: 14,
                              backgroundColor: colors.primarySoft,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <CollapsedRailIcon label={item.label} color={colors.primary} />
                          </View>
                        ) : (
                          <View
                            style={[
                              {
                                width: "100%",
                                height: 44,
                                alignItems: "center",
                                justifyContent: "center",
                              },
                              isHovered && {
                                backgroundColor: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.05)",
                                borderRadius: 12,
                              },
                            ]}
                          >
                            <CollapsedRailIcon
                              label={item.label}
                              color={isHovered ? colors.ink : colors.textSecondary}
                            />
                          </View>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
            {!useWorkspaceShell ? (
              <>
                <View
                  style={[
                    styles.brandRow,
                    isTrainer && styles.trainerBrandRow,
                  ]}
                >
                  <AppLogo size={isTrainer ? 46 : 44} />
                  <View>
                    <Text style={styles.brandName}>
                      Pulse<Text style={{ color: "#E91E63" }}>Fit</Text>
                    </Text>
                    <Text style={styles.brandRole}>
                      {resolvedRoleLabel.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.navList,
                    isTrainer && styles.trainerNavList,
                  ]}
                >
                  {sidebarItems.map((item) => {
                    const isActive = item.label === activeLabel;
                    return (
                      <View key={item.label}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ selected: isActive }}
                          onPress={() => {
                            if (!item.route) return;
                            if (item.route === "AppTabs") {
                              navigation.navigate("AppTabs", {
                                screen: "Dashboard",
                              });
                              return;
                            }
                            if (item.route === "Settings") {
                              navigation.navigate(item.route, item.params);
                              return;
                            }
                            navigation.navigate(item.route, item.params);
                          }}
                          style={({ pressed }) => [
                            styles.navItem,
                            isTrainer && styles.trainerNavItem,
                            isActive && styles.navItemActive,
                            isTrainer && isActive && styles.trainerNavActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Ionicons
                            name={item.icon}
                            size={isTrainer ? 20 : 22}
                            color={
                              isActive
                                ? colors.primary
                                : colors.textSecondary
                            }
                          />
                          <Text
                            style={[
                              styles.navLabel,
                              isTrainer && styles.trainerNavLabel,
                              isActive && styles.navLabelActive,
                            ]}
                          >
                            {item.label}
                          </Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                {!isTrainer ? (
                  <View style={styles.sidebarFooter}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Open trainer account menu"
                      onPress={() => setAccountMenuOpen(true)}
                      style={({ pressed }) => [
                        styles.profileCard,
                        isTrainer && styles.trainerProfileCard,
                        pressed && styles.pressed,
                      ]}
                    >
                      <LinearGradient
                          colors={
                            isTrainer
                              ? ["#E91E63", "#E91E63"]
                              : ["rgba(0, 122, 255, 0.14)", "#007AFF"]
                          }
                          style={styles.avatar}
                        >
                          <Text style={styles.avatarText}>
                            {initials(userName) || "U"}
                          </Text>
                        </LinearGradient>
                        <View style={styles.profileCopy}>
                          <Text numberOfLines={1} style={styles.profileName}>
                            {isGymOwner ? savedGymName : userName}
                          </Text>
                          <Text numberOfLines={1} style={styles.profileRole}>
                            {resolvedRoleLabel}
                          </Text>
                        </View>
                        <Ionicons
                          name="chevron-down"
                          size={18}
                          color={colors.textSecondary}
                        />
                      </Pressable>
                  </View>
                ) : null}
              </>
            ) : null}
          </ScrollView>
          )
        ) : null}

        {!isDesktop ? (
          <>
          <View style={styles.mobileBrandBar}>
            <View style={styles.mobileBrandGroup}>
              <AppLogo size={36} />
              <Text style={styles.mobileBrandName}>
                Pulse<Text style={{ color: "#E91E63" }}>Fit</Text>
              </Text>
              <View style={styles.mobileIdentityCopy}>
                <Text numberOfLines={1} style={styles.mobileIdentityName}>
                  {isGymOwner ? savedGymName : userName}
                </Text>
                <Text numberOfLines={1} style={styles.mobileIdentityRole}>
                  {resolvedRoleLabel}
                </Text>
              </View>
            </View>
            <View style={styles.mobileBrandActions}>
              <MobileBrandButton
                label={mobileMenuVisible ? "Close menu" : "Open menu"}
                icon={mobileMenuVisible ? "close" : "menu-outline"}
                onPress={() => setMobileMenuVisible((visible) => !visible)}
              />
              <MobileBrandButton
                label="Notifications"
                icon="notifications-outline"
                onPress={() => navigation.navigate("Notifications")}
              />
              <MobileBrandButton
                label="Profile"
                icon="person-outline"
                onPress={() => navigation.navigate("Profile")}
              />
            </View>
          </View>
          {mobileMenuVisible ? (
            <ScrollView
              style={Platform.OS === "web" ? ({ maxHeight: "70vh", overflowY: "auto" } as any) : { maxHeight: 420 }}
              contentContainerStyle={styles.mobileMenuPanel}
              showsVerticalScrollIndicator
            >
              {sidebarItems.map((item) => {
                const isActive =
                  item.label === activeLabel ||
                  (item.label === "Staff" && activeLabel === "Receptionists");
                return (
                  <Pressable
                    key={item.label}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    onPress={() => {
                      if (!item.route) return;
                      setMobileMenuVisible(false);
                      if (item.route === "AppTabs") {
                        navigation.navigate("AppTabs", { screen: "Dashboard" });
                        return;
                      }
                      navigation.navigate(item.route, item.params);
                    }}
                    style={({ pressed }) => [
                      styles.mobileMenuItem,
                      isActive && styles.mobileMenuItemActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name={item.icon}
                      size={20}
                      color={isActive ? colors.primary : colors.textSecondary}
                    />
                    <Text style={[styles.mobileMenuLabel, isActive && styles.mobileMenuLabelActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
          </>
        ) : null}

        <View
          style={[styles.mainPanel, useWorkspaceShell && { backgroundColor: colors.background, paddingHorizontal: 16, paddingTop: 8, gap: 8, marginLeft: isDesktop ? (webMenuVisible ? 315 : 80) : 0 }]}
        >
          {useWorkspaceShell ? (
            <View style={styles.sharedOwnerHeader}>
              <View style={styles.sharedOwnerGreeting}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Text numberOfLines={1} style={styles.sharedOwnerTitle}>
                    Welcome to {savedGymName}
                  </Text>
                </View>
                {isGymOwner && paymentGraceEndsAt ? (
                  <View style={styles.sharedOwnerSubRow}>
                    <Text style={styles.sharedOwnerPaymentInlineText}>
                      {(() => {
                        const days = Math.max(
                          0,
                          Math.ceil(
                            (Date.parse(String(paymentGraceEndsAt)) -
                              Date.now()) /
                              86400000,
                          ),
                        );
                        return `Payment due in ${days} ${days === 1 ? "day" : "days"}`;
                      })()}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.sharedOwnerActions}>
                <View style={{ position: "relative", zIndex: 80 }}>
                  <View style={styles.sharedOwnerSearchWrap}>
                    <SearchSvg size={15} color={colors.textSecondary} />
                    <TextInput
                      accessibilityLabel="Search members"
                      placeholder="Search members..."
                      placeholderTextColor={colors.textPlaceholder}
                      style={styles.sharedOwnerSearchInput}
                      value={headerMemberSearch}
                      onChangeText={setHeaderMemberSearch}
                      onSubmitEditing={() => {
                        if (headerSearchResults[0]) {
                          openSearchedMember(headerSearchResults[0].id);
                        }
                      }}
                    />
                    {headerMemberSearch ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Clear member search"
                        onPress={() => setHeaderMemberSearch("")}
                      >
                        <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                  </View>

                  {normalizedHeaderQuery.length > 0 ? (
                    <View
                      style={{
                        position: "absolute",
                        top: 44,
                        right: 0,
                        width: 340,
                        zIndex: 120,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.card,
                        overflow: "hidden",
                        shadowColor: colors.shadowColor,
                        shadowOpacity: 0.22,
                        shadowRadius: 16,
                        shadowOffset: { width: 0, height: 8 },
                        elevation: 12,
                      }}
                    >
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderBottomWidth: 1,
                          borderBottomColor: colors.borderSubtle,
                          backgroundColor: colors.background,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: "700",
                            letterSpacing: 0.6,
                            textTransform: "uppercase",
                            color: colors.textSecondary,
                          }}
                        >
                          {`Matching Members (${headerSearchResults.length})`}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Close search results"
                          onPress={() => setHeaderMemberSearch("")}
                        >
                          <Text style={{ fontSize: 11, fontWeight: "700", color: colors.primary }}>
                            Close
                          </Text>
                        </Pressable>
                      </View>
                      {headerSearchResults.length > 0 ? (
                        headerSearchResults.map((member: any, idx: number) => {
                          const fullName =
                            `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim() || "Member";
                          const code = String(member.member_code ?? "");
                          const compactCode =
                            code.length > 14 ? `${code.slice(0, 8)}…${code.slice(-4)}` : code || "No ID";
                          const planName = member.membership_plan_name || "No plan";
                          const isLast = idx === headerSearchResults.length - 1;
                          return (
                            <Pressable
                              key={member.id}
                              accessibilityRole="button"
                              accessibilityLabel={`Open member ${fullName}`}
                              onPress={() => openSearchedMember(member.id)}
                              style={(state: any) => [
                                {
                                  flexDirection: "row",
                                  alignItems: "center",
                                  gap: 10,
                                  paddingHorizontal: 14,
                                  paddingVertical: 10,
                                  borderBottomWidth: isLast ? 0 : 1,
                                  borderBottomColor: colors.borderSubtle,
                                },
                                state?.hovered && { backgroundColor: colors.disabledSurface },
                              ]}
                            >
                              <View
                                style={{
                                  width: 34,
                                  height: 34,
                                  borderRadius: 17,
                                  alignItems: "center",
                                  justifyContent: "center",
                                  backgroundColor: colors.primarySoft,
                                  flexShrink: 0,
                                }}
                              >
                                <Text style={{ fontSize: 12, fontWeight: "700", color: colors.primary }}>
                                  {initials(fullName) || "M"}
                                </Text>
                              </View>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text
                                  numberOfLines={1}
                                  style={{ fontSize: 13, fontWeight: "700", color: colors.ink }}
                                >
                                  {fullName}
                                </Text>
                                <Text
                                  numberOfLines={1}
                                  style={{ fontSize: 11, color: colors.textSecondary, marginTop: 1 }}
                                >
                                  {`${compactCode} · ${planName}`}
                                </Text>
                              </View>
                              <Ionicons name="chevron-forward" size={15} color={colors.textSecondary} />
                            </Pressable>
                          );
                        })
                      ) : (
                        <View style={{ paddingHorizontal: 14, paddingVertical: 14, alignItems: "center" }}>
                          <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                            {`No member found for "${headerMemberSearch.trim()}"`}
                          </Text>
                        </View>
                      )}
                    </View>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open notifications"
                  onPress={() => navigation.navigate("Notifications")}
                  style={styles.sharedOwnerIcon}
                >
                  <BellSvg size={16} color={colors.ink} />
                  <View style={styles.sharedOwnerBadgeDot} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Toggle theme"
                  onPress={toggleColorScheme}
                  style={styles.sharedOwnerIcon}
                >
                  <SunSvg size={16} color={colors.primary} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open workspace profile menu"
                  onPress={() => setAccountMenuOpen(true)}
                  style={styles.sharedOwnerProfile}
                >
                  <View style={styles.sharedOwnerAvatar}>
                    <Text style={styles.sharedOwnerAvatarText}>
                      {initials(isGymOwner ? savedGymName : userName) || "ZF"}
                    </Text>
                  </View>
                  <View style={styles.sharedOwnerProfileCopy}>
                    <Text
                      numberOfLines={1}
                      style={styles.sharedOwnerProfileName}
                    >
                      {isGymOwner ? savedGymName : userName}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-down"
                    size={13}
                    color={colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>
          ) : null}
          {isTrainer ? (
            <View style={styles.sharedTrainerHeader}>
              <View style={styles.sharedTrainerGreeting}>
                <Text style={styles.sharedTrainerName}>
                  {firstName(userName)}!
                </Text>
                <Text style={styles.sharedTrainerMessage}>
                  You're doing great. Keep pushing!
                </Text>
              </View>
              <View style={styles.sharedTrainerActions}>
                {showTrainerSearch ? (
                  <View style={styles.sharedTrainerSearch}>
                    <Ionicons name="search-outline" size={21} color="#007AFF" />
                    <TextInput
                      value={resolvedTrainerSearch}
                      onChangeText={setResolvedTrainerSearch}
                      placeholder="Search clients..."
                      placeholderTextColor={colors.textPlaceholder}
                      style={styles.sharedTrainerSearchInput}
                    />
                    {resolvedTrainerSearch ? (
                      <Pressable accessibilityRole="button"
                        accessibilityLabel="Clear search"
                        onPress={() => setResolvedTrainerSearch("")}
                      >
                        <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open attendance calendar"
                  onPress={() => navigation.navigate("Attendance")}
                  style={styles.sharedTrainerDate}
                >
                  <Ionicons name="calendar-outline" size={20} color="#007AFF" />
                  <Text style={styles.sharedTrainerDateText}>
                    {trainerDate}
                  </Text>
                  <Ionicons name="chevron-down" size={17} color="#007AFF" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open notifications"
                  onPress={() => navigation.navigate("Notifications")}
                  style={styles.sharedTrainerIcon}
                >
                  <Ionicons
                    name="notifications-outline"
                    size={24}
                    color="#007AFF"
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Open trainer profile menu"
                  onPress={() => setAccountMenuOpen(true)}
                  style={styles.sharedTrainerProfile}
                >
                  <View style={styles.sharedTrainerProfileInner}>
                    <Ionicons name="person" size={22} color="#007AFF" />
                  </View>
                </Pressable>
              </View>
            </View>
          ) : null}
          <ScrollView
            scrollEnabled={isDesktop}
            showsVerticalScrollIndicator={false}
            style={styles.dashboardContentScroll}
          >
            {children}
          </ScrollView>
        </View>
      </View>
      {accountMenuOpen ? (
        <Modal
          visible
          transparent
          animationType={reduceMotion ? "none" : "fade"}
          onRequestClose={() => setAccountMenuOpen(false)}
        >
          <View
            style={[
              styles.ownerAccountBackdrop,
              isTrainer && styles.trainerAccountBackdrop,
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close account menu"
              style={StyleSheet.absoluteFill}
              onPress={() => setAccountMenuOpen(false)}
            />
            <View
              style={[
                styles.ownerAccountMenu,
                isTrainer && styles.trainerAccountMenu,
              ]}
            >
              <View
                style={[
                  styles.ownerAccountIdentity,
                  isTrainer && styles.trainerAccountIdentity,
                ]}
              >
                <View
                  style={[
                    styles.ownerAccountAvatar,
                    isTrainer && styles.trainerAccountAvatar,
                  ]}
                >
                  <Text style={styles.ownerAccountAvatarText}>
                    {initials(isGymOwner ? savedGymName : userName) || "U"}
                  </Text>
                </View>
                <View style={styles.ownerAccountCopy}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.ownerAccountName,
                      !isTrainer && { color: colors.ink, fontSize: 15 },
                      isTrainer && styles.trainerAccountName,
                    ]}
                  >
                    {isGymOwner ? savedGymName : userName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.ownerAccountEmail,
                      !isTrainer && { color: colors.textSecondary, fontSize: 12 },
                      isTrainer && styles.trainerAccountEmail,
                    ]}
                  >
                    {user?.email ?? resolvedRoleLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.ownerAccountDivider} />
              <OwnerAccountItem
                icon="person-outline"
                label="My Profile"
                trainer={isTrainer}
                onPress={() => {
                  setAccountMenuOpen(false);
                  navigation.navigate("Profile", { view: "my_profile" });
                }}
                styles={styles}
              />
              {isTrainer ? (
                <OwnerAccountItem
                  icon="star-outline"
                  label="My Ratings & Reviews"
                  trainer
                  onPress={() => {
                    setAccountMenuOpen(false);
                    navigation.navigate("Profile", { view: "ratings" });
                  }}
                  styles={styles}
                />
              ) : isGymOwner ? (
                <>
                  <OwnerAccountItem
                    icon="settings-outline"
                    label="Settings"
                    onPress={() => {
                      setAccountMenuOpen(false);
                      navigation.navigate("Settings");
                    }}
                    styles={styles}
                  />
                </>
              ) : null}
              <OwnerAccountItem
                icon="notifications-outline"
                label="Notifications"
                trainer={isTrainer}
                onPress={() => {
                  setAccountMenuOpen(false);
                  navigation.navigate("Notifications");
                }}
                styles={styles}
              />
              {isTrainer ? (
                <OwnerAccountItem
                  icon="shield-checkmark-outline"
                  label="Security"
                  trainer
                  onPress={() => {
                    setAccountMenuOpen(false);
                    navigation.navigate("Profile", { view: "security" });
                  }}
                  styles={styles}
                />
              ) : isGymOwner ? (
                <OwnerAccountItem
                  icon="shield-checkmark-outline"
                  label="Security"
                  onPress={() => {
                    setAccountMenuOpen(false);
                    navigation.navigate("FeaturePlaceholder", {
                      title: "Security",
                    });
                  }}
                  styles={styles}
                />
              ) : null}
              {isTrainer ? (
                <OwnerAccountItem
                  icon={isDark ? "sunny-outline" : "moon-outline"}
                  label={`Theme: ${isDark ? "Dark" : "Light"}`}
                  trainer
                  onPress={toggleColorScheme}
                  styles={styles}
                />
              ) : null}
              <View style={styles.ownerAccountDivider} />
              <OwnerAccountItem
                icon="log-out-outline"
                label={logout.isPending ? "Logging out..." : "Log out"}
                trainer={isTrainer}
                danger
                disabled={logout.isPending}
                onPress={() => {
                  setAccountMenuOpen(false);
                  requestLogoutConfirmation(() => logout.mutate());
                }}
                styles={styles}
              />
            </View>
          </View>
        </Modal>
      ) : null}
    </Screen>
  ));
    }
  }
}

export function GymOwnerSidebarView({ model }: { model: ReturnType<typeof useGymOwnerSidebarPresentation> }): React.ReactNode {
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles, colors, ownerNavItems, workspaceSubtitle = "Gym Owner Workspace", showBadges = true, activeLabel, onNavigate, userCounts, memberInquiryCount, onCollapse } = model.props;
      return (
        <View style={[styles.ownerSidebarContent, { flex: 1, minHeight: 0, height: "100%" }]}>
          <View style={[styles.ownerBrandRow, { flexShrink: 0 }]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 11 }}>
              <AppLogo size={38} />
              <View>
                <Text style={styles.ownerBrandName}>
                  Pulse<Text style={{ color: colors.primary }}>Fit</Text>
                </Text>
                <Text style={styles.ownerBrandRole}>{workspaceSubtitle}</Text>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Collapse navigation menu"
              onPress={() => onCollapse?.()}
              style={({ pressed }) => [pressed && styles.pressed, { padding: 4 }]}
            >
              <Ionicons name="chevron-back" size={16} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            style={[
              { flex: 1, minHeight: 0 },
              Platform.OS === "web" && ({ overflowY: "auto", overflowX: "hidden" } as any),
            ]}
            contentContainerStyle={{ paddingBottom: 12 }}
            showsVerticalScrollIndicator
          >
            {[
              { title: undefined, labels: ["Dashboard"] },
              { title: "PEOPLE", labels: ["Members", "Trainers", "Staff", "Invitations", "Inquiries"] },
              { title: "OPERATIONS", labels: ["Attendance", "Workouts", "Nutrition"] },
              { title: "BUSINESS", labels: ["Payments", "Membership Plans", "Reports", "Ratings & Feedback"] },
            ].map((section, sectionIndex) => {
              const sectionItems = ownerNavItems.filter((item: any) => section.labels.includes(item.label));
              if (sectionItems.length === 0) return null;
              return (
              <View key={section.title ?? "primary"}>
                {sectionIndex > 1 ? <View style={styles.ownerNavDivider} /> : null}
                <View style={styles.ownerNavSection}>
                  {section.title ? <Text style={styles.ownerNavSectionTitle}>{section.title}</Text> : null}
                  {sectionItems.map((item: any) => {
                    const active =
                      item.label === activeLabel ||
                      (item.label === "Staff" && activeLabel === "Receptionists");
                    const isHovered = hoveredItem === item.label;
                    const badge = showBadges
                      ? item.label === "Members"
                        ? (userCounts?.member ?? 2)
                        : item.label === "Trainers"
                          ? (userCounts?.trainer ?? 1)
                          : item.label === "Inquiries"
                            ? memberInquiryCount
                            : undefined
                      : undefined;
                    return <Pressable
                      key={item.label}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onHoverIn={() => setHoveredItem(item.label)}
                      onHoverOut={() => setHoveredItem((prev) => prev === item.label ? null : prev)}
                      onPress={() => item.route && onNavigate(item.route, item.label === "Dashboard" ? { screen: "Dashboard" } : item.params)}
                      style={({ pressed }) => [styles.ownerNavItem, !active && isHovered && { backgroundColor: colors.surfaceMuted }, active && styles.ownerNavItemActive, pressed && styles.pressed]}
                    >
                      <Ionicons name={item.icon} size={20} color={active ? colors.primary : isHovered ? colors.ink : colors.textSecondary} />
                      <Text style={[styles.ownerNavLabel, isHovered && !active && { color: colors.ink }, active && styles.ownerNavLabelActive]}>{item.label}</Text>
                      {badge != null ? <View style={styles.ownerNavBadge}><Text style={styles.ownerNavBadgeText}>{badge}</Text></View> : null}
                    </Pressable>;
                  })}
                </View>
              </View>
              );
            })}
          </ScrollView>

          <View style={{ flexShrink: 0 }}>
            <View style={styles.ownerNavDivider} />
            {ownerNavItems.filter((item: any) => item.label === "Account").map((item: any) => {
              const active = item.label === activeLabel;
              return <Pressable key={item.label} accessibilityRole="button" accessibilityState={{ selected: active }} onPress={() => item.route && onNavigate(item.route, item.params)} style={({ pressed }) => [styles.ownerNavItem, active && styles.ownerNavItemActive, pressed && styles.pressed]}>
                <Ionicons name={item.icon} size={20} color={active ? colors.primary : colors.textSecondary} />
                <Text style={[styles.ownerNavLabel, active && styles.ownerNavLabelActive]}>Account</Text>
              </Pressable>;
            })}
          </View>
        </View>
      );
    }
  }
}

export function OwnerAccountItemView({ model }: { model: ReturnType<typeof useOwnerAccountItemPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { disabled, onPress, styles, trainer, icon, danger, label } = model.props;
      return ((
    <Pressable accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.ownerAccountItem,
        trainer && styles.trainerAccountItem,
        pressed && styles.pressed,
        disabled && styles.ownerAccountDisabled,
      ]}
    >
      <Ionicons
        name={icon}
        size={trainer ? 20 : 19}
        color={danger ? "#FF3B30" : trainer ? "#E91E63" : "#E91E63"}
      />
      <Text
        style={[
          styles.ownerAccountItemText,
          trainer && styles.trainerAccountItemText,
          danger && styles.ownerAccountDanger,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  ));
    }
  }
}

export function MobileBrandButtonView({ model }: { model: ReturnType<typeof useMobileBrandButtonPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { label, onPress, stylesStatic, icon, colors } = model.props;
      return ((
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        stylesStatic.mobileBrandButton,
        pressed && stylesStatic.pressed,
      ]}
    >
      <Ionicons name={icon} size={18} color={colors.primary} />
    </Pressable>
  ));
    }
  }
}

export function PulseDashboardHeaderView({ model }: { model: ReturnType<typeof usePulseDashboardHeaderPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles, title, subtitle, colors, resolvedDate, onSearch, HeaderCircleButton, onNotifications, notificationBadge, onMessages } = model.props;
      return ((
    <View style={styles.header}>
      <View style={styles.headerCopy}>
        <Text
          maxFontSizeMultiplier={1.1}
          numberOfLines={2}
          style={styles.title}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={1.1}
          numberOfLines={2}
          style={styles.subtitle}
        >
          {subtitle}
        </Text>
      </View>
      <View style={styles.headerActions}>
        <View style={styles.datePill}>
          <Ionicons
            name="calendar-outline"
            size={18}
            color={colors.textSecondary}
          />
          <Text numberOfLines={1} style={styles.dateText}>
            {resolvedDate}
          </Text>
        </View>
        {onSearch ? (
          <HeaderCircleButton icon="search-outline" onPress={onSearch} />
        ) : null}
        {onNotifications ? (
          <HeaderCircleButton
            icon="notifications-outline"
            badge={notificationBadge}
            onPress={onNotifications}
          />
        ) : null}
        {onMessages ? (
          <HeaderCircleButton
            icon="chatbubble-ellipses-outline"
            onPress={onMessages}
          />
        ) : null}
      </View>
    </View>
  ));
    }
  }
}

export function HeaderCircleButtonView({ model }: { model: ReturnType<typeof useHeaderCircleButtonPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { onPress, styles, icon, colors, badge } = model.props;
      return ((
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === "notifications-outline" ? `Open notifications${badge ? `, ${badge} unread` : ""}` : icon === "chatbubble-ellipses-outline" ? "Open messages" : "Search"}
      onPress={onPress}
      style={({ pressed }) => [styles.circleButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={22} color={colors.ink} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  ));
    }
  }
}
