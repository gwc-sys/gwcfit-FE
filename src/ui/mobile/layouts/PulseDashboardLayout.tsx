import { Pressable } from "../components/NativePressable";
import { AdaptiveGlassSurface } from "../components/AdaptiveGlassSurface";
import { useReducedMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { Modal, ScrollView, Text, TextInput, View, useWindowDimensions } from "react-native";
import { initials } from "../../../utils/formatters";
import { requestLogoutConfirmation } from "../../../utils/logoutConfirmation";
import { Screen, EmbeddedScreenContext } from "../components/Screen";
import { createWorkspaceChromeStyles } from "./WorkspaceChrome.styles";
import { AppLogo } from "../../../components/AppLogo";
import { getMobileGlassTokens } from "../theme/theme";
import type * as React from "react";
import type { usePulseDashboardLayoutPresentation, useGymOwnerSidebarPresentation, useOwnerAccountItemPresentation, useMobileBrandButtonPresentation, usePulseDashboardHeaderPresentation, useHeaderCircleButtonPresentation } from "../../../components/dashboard/PulseDashboardLayout";

export function PulseDashboardLayoutView({ model }: { model: ReturnType<typeof usePulseDashboardLayoutPresentation> }): React.ReactNode {
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { hideDefaultHeader, styles, contentStyle, refreshControl, isDesktop: _isDesktop, isTrainer, isGymOwner, GymOwnerSidebar, activeLabel, navigation, colors, resolvedRoleLabel, sidebarItems, setAccountMenuOpen, userName, MobileBrandButton, firstName, ownerDate, unreadNotificationCount, showTrainerSearch, resolvedTrainerSearch, setResolvedTrainerSearch, trainerDate, children, accountMenuOpen, user, OwnerAccountItem, isDark, toggleColorScheme, logout } = model.props;
      const chrome = createWorkspaceChromeStyles(colors, width);
      const isDashboard = activeLabel === "Dashboard" || activeLabel === "Overview";
      const workspaceScrolls = isDashboard || Boolean(contentStyle);
      const showBack = navigation.getState?.().type === "stack" && navigation.canGoBack?.();
      return (
    <Screen reference scroll={workspaceScrolls} noPadding style={[chrome.root, { backgroundColor: colors.background }]} contentContainerStyle={[workspaceScrolls ? chrome.dashboardContent : chrome.pageContent, contentStyle]} refreshControl={refreshControl}>
      {!hideDefaultHeader && (isDashboard || isTrainer || isGymOwner) ? <View style={chrome.navigationBar}>
        {showBack ? (
          <AdaptiveGlassSurface variant="regular" shape="circle" interactive>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={[chrome.iconButton, { backgroundColor: "transparent", borderWidth: 0 }]}>
              <Ionicons name="chevron-back" size={22} color={colors.primary} />
            </Pressable>
          </AdaptiveGlassSurface>
        ) : null}
        <View style={chrome.brand}>
          <View style={chrome.brandMark}><AppLogo size={22} /></View>
          <View style={chrome.identity}>
            <Text numberOfLines={2} style={chrome.brandName}>{user?.gym_name?.trim() || (user?.gym_id ? "Your gym" : "PulseFit")}</Text>
            <Text numberOfLines={1} style={chrome.role}>{resolvedRoleLabel}</Text>
          </View>
        </View>
        <AdaptiveGlassSurface variant="regular" shape="circle" interactive>
          <Pressable accessibilityRole="button" accessibilityLabel={`Notifications${unreadNotificationCount ? `, ${unreadNotificationCount} unread` : ""}`} onPress={() => navigation.navigate("Notifications")} style={({ pressed }) => [chrome.iconButton, { backgroundColor: "transparent", borderWidth: 0 }, pressed && chrome.pressed]}>
            <Ionicons name="notifications-outline" size={21} color={colors.ink} />
            {unreadNotificationCount > 0 ? <View style={[chrome.notificationDot, { minWidth: 18, height: 18, width: undefined, borderRadius: 9, top: 2, right: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }]}><Text style={{ color: "#FFFFFF", fontSize: 10, fontWeight: "700" }}>{unreadNotificationCount >= 10 ? "10+" : unreadNotificationCount}</Text></View> : null}
          </Pressable>
        </AdaptiveGlassSurface>
        <AdaptiveGlassSurface variant={isGymOwner ? "regular" : "tinted"} shape="circle" interactive>
          <Pressable accessibilityRole="button" accessibilityLabel={isGymOwner ? "Open my account" : "Open account menu"} onPress={() => (isGymOwner ? navigation.navigate("Profile", { view: "hub" }) : setAccountMenuOpen(true))} style={({ pressed }) => [chrome.accountButton, { backgroundColor: "transparent", borderWidth: 0 }, pressed && chrome.pressed]}>
            {isGymOwner ? <Ionicons name="person-circle-outline" size={28} color={colors.primary} /> : <Text style={chrome.accountInitials}>{initials(userName) || "U"}</Text>}
          </Pressable>
        </AdaptiveGlassSurface>
      </View> : null}
      {!hideDefaultHeader && isTrainer && showTrainerSearch ? (
        <AdaptiveGlassSurface variant="regular" shape="capsule" interactive style={{ marginHorizontal: width < 380 ? 16 : width >= 768 ? 28 : 20, marginVertical: 10 }}>
          <View style={[chrome.searchBar, { marginHorizontal: 0, marginVertical: 0, backgroundColor: "transparent", borderWidth: 0 }]}>
            <Ionicons name="search-outline" size={19} color={getMobileGlassTokens(isDark).textSecondary} />
            <TextInput accessibilityLabel="Search clients" value={resolvedTrainerSearch} onChangeText={setResolvedTrainerSearch} placeholder="Search clients" placeholderTextColor={getMobileGlassTokens(isDark).textTertiary} style={chrome.searchInput} />
            {resolvedTrainerSearch ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setResolvedTrainerSearch("")} style={chrome.clearButton}><Ionicons name="close-circle" size={19} color={getMobileGlassTokens(isDark).textSecondary} /></Pressable> : null}
          </View>
        </AdaptiveGlassSurface>
      ) : null}
      {!hideDefaultHeader && isDashboard && isGymOwner ? <View style={[chrome.overview, { paddingTop: 12, paddingBottom: 16 }]}>
        <Text style={chrome.subtitle}>{new Date().getHours() < 12 ? "Good morning," : new Date().getHours() < 18 ? "Good afternoon," : "Good evening,"}</Text>
        <Text accessibilityRole="header" style={chrome.title}>{userName}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Open attendance calendar" onPress={() => navigation.navigate("Attendance")} style={{ minHeight: 44, justifyContent: "center" }}><Text style={chrome.role}>{ownerDate}</Text></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Add member" onPress={() => navigation.navigate("Invitations")} style={chrome.iconButton}><Ionicons name="person-add-outline" size={20} color={colors.primary} /></Pressable>
        </View>
      </View> : null}
      {!hideDefaultHeader && isDashboard && isTrainer ? <Pressable accessibilityRole="button" accessibilityLabel="Open attendance calendar" onPress={() => navigation.navigate("Attendance")} style={chrome.trainerDate}><Ionicons name="calendar-outline" size={18} color={colors.primary} /><Text style={chrome.dateText}>{trainerDate}</Text></Pressable> : null}
      <EmbeddedScreenContext.Provider value={!workspaceScrolls}>
        <View style={[workspaceScrolls ? chrome.dashboardBody : chrome.screenBody, hideDefaultHeader && { paddingHorizontal: 0, gap: 0 }, isTrainer && isDashboard && { gap: 16 }]}>{children}</View>
      </EmbeddedScreenContext.Provider>
      {accountMenuOpen && !isGymOwner ? (
        <Modal
          visible
          transparent
          animationType={reduceMotion ? "none" : "fade"}
          onRequestClose={() => setAccountMenuOpen(false)}
        >
          <Pressable accessibilityRole="button"
            style={[
              styles.ownerAccountBackdrop,
              isTrainer && styles.trainerAccountBackdrop,
            ]}
            onPress={() => setAccountMenuOpen(false)}
          >
            <AdaptiveGlassSurface
              variant="regular"
              shape="rounded"
              cornerRadius={22}
              elevated
              style={[
                styles.ownerAccountMenu,
                isTrainer && styles.trainerAccountMenu,
                { backgroundColor: "transparent", borderWidth: 0, paddingVertical: 0 },
              ]}
            >
            <Pressable accessibilityRole="button"
              style={{ width: "100%" }}
              onPress={(event) => event.stopPropagation()}
             accessible={false} importantForAccessibility="no">
              <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={{ flexShrink: 1 }}>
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
                    {initials(isGymOwner ? (user?.gym_name || userName) : userName) || "U"}
                  </Text>
                </View>
                <View style={styles.ownerAccountCopy}>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.ownerAccountName,
                      !isTrainer && { color: colors.ink },
                      isTrainer && styles.trainerAccountName,
                    ]}
                  >
                    {isGymOwner ? (user?.gym_name || userName) : userName}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.ownerAccountEmail,
                      !isTrainer && { color: colors.textSecondary },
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
              ) : (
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
              )}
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
              ) : (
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
              )}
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
              </ScrollView>
            </Pressable>
            </AdaptiveGlassSurface>
          </Pressable>
        </Modal>
      ) : null}
    </Screen>
      );
    }
  }
}

export function GymOwnerSidebarView({ model }: { model: ReturnType<typeof useGymOwnerSidebarPresentation> }): React.ReactNode {
  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  switch (model.kind) {
    case "view1": {
      const { styles, colors, ownerNavItems, activeLabel, onNavigate } = model.props;
      return ((
    <>
      <View style={styles.ownerBrandRow}>
        <View style={styles.ownerBrandMark}>
          <AppLogo size={32} />
        </View>
        <View>
          <Text style={styles.ownerBrandName}>
            Pulse<Text style={styles.ownerBrandAccent}>Fit</Text>
          </Text>
          <Text style={styles.ownerBrandRole}>Gym Owner Panel</Text>
        </View>
      </View>
      <View style={styles.ownerNavList}>
        {ownerNavItems.filter((item) => item.label !== "Messages" && item.label !== "Settings").map((item) => {
          const active = item.label === activeLabel;
          return (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() =>
                item.route &&
                onNavigate(
                  item.route,
                  item.label === "Dashboard"
                    ? { screen: "Dashboard" }
                    : item.params,
                )
              }
              style={({ pressed }) => [
                styles.ownerNavItem,
                active && styles.ownerNavItemActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={item.icon}
                size={18}
                color={active ? colors.white : colors.muted}
              />
              <Text
                style={[
                  styles.ownerNavLabel,
                  active && styles.ownerNavLabelActive,
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: activeLabel === "Settings" }}
        onPress={() => onNavigate("Settings")}
        style={({ pressed }) => [
          styles.ownerNavItem,
          activeLabel === "Settings" && styles.ownerNavItemActive,
          pressed && styles.pressed,
        ]}
      >
        <Ionicons
          name="settings-outline"
          size={18}
          color={activeLabel === "Settings" ? colors.white : colors.muted}
        />
        <Text
          style={[
            styles.ownerNavLabel,
            activeLabel === "Settings" && styles.ownerNavLabelActive,
          ]}
        >
          Settings
        </Text>
      </Pressable>
      <View style={styles.ownerQuickActions}>
        <Text style={styles.ownerQuickTitle}>Quick Actions</Text>
        {[
          ["Add Member", "person-add-outline", "Invitations"],
          ["Add Trainer", "person-add-outline", "Trainers"],
          ["Mark Attendance", "checkmark-circle-outline", "Attendance"],
          ["Create Plan", "document-outline", "MembershipPlans"],
        ].map(([label, icon, route]) => (
          <Pressable accessibilityRole="button"
            key={label}
            onPress={() => onNavigate(route)}
            style={styles.ownerQuickRow}
          >
            <Ionicons
              name={icon as keyof typeof Ionicons.glyphMap}
              size={17}
              color={colors.primary}
            />
            <Text style={styles.ownerQuickText}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </>
  ));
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
     accessibilityState={{ disabled: disabled }}>
      <Ionicons
        name={icon}
        size={trainer ? 20 : 19}
        color={danger ? "#FF3B30" : "#E91E63"}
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
          
          numberOfLines={2}
          style={styles.title}
        >
          {title}
        </Text>
        <Text
          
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
