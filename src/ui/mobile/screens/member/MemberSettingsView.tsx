import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";
import type { useMemberSettingsScreenPresentation } from "../../../../screens/member/MemberFeatureScreens";
import { getApiErrorMessage } from "../../../../services/api/client";
import { changePasswordSchema } from "../../../../validation/auth";
import { requestLogoutConfirmation } from "../../../../utils/logoutConfirmation";
import {
  DEFAULT_ACTIVITY_NOTIFICATION_PREFS,
  FITNESS_NOTIFICATION_CATEGORIES,
} from "../../../../services/activityNotifications";

type Props = { model: ReturnType<typeof useMemberSettingsScreenPresentation> };
type SettingsTab = "preferences" | "health" | "appearance" | "security";

function getInitials(name?: string | null, fallback = "MB"): string {
  if (!name || !name.trim()) return fallback;
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
  }
  return parts[0].slice(0, 2).toUpperCase();
}

export function MemberSettingsView({ model }: Props) {
  const { width, height } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const p = model.props;
  const isDark = p.isDark ?? true;
  const palette = getMobileSemanticPalette(isDark);
  const styles = getMemberSettingsStyles(isDark);
  const GlassSurface = typeof AdaptiveGlassSurface === "function" ? AdaptiveGlassSurface : View;
  const [activeTab, setActiveTab] = useState<SettingsTab>("preferences");
  const [error, setError] = useState<string>();
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [appleWatchSync, setAppleWatchSync] = useState(
    p.appleWatchSync ?? true,
  );
  const [faceIdAuth, setFaceIdAuth] = useState(p.faceIdAuth ?? true);
  const health = (p as any).healthSettings;
  const savedGoals = health?.goals;
  const [stepsGoalInput, setStepsGoalInput] = useState(String(savedGoals?.steps_goal ?? 10000));
  const [distanceGoalInput, setDistanceGoalInput] = useState(String(savedGoals?.distance_goal_km ?? 5));
  const [caloriesGoalInput, setCaloriesGoalInput] = useState(String(savedGoals?.calories_goal ?? 300));
  const [minutesGoalInput, setMinutesGoalInput] = useState(String(savedGoals?.active_minutes_goal ?? 30));
  const [weeklyDaysInput, setWeeklyDaysInput] = useState(String(savedGoals?.weekly_active_days_goal ?? 5));
  const [weeklyStepsInput, setWeeklyStepsInput] = useState(String(savedGoals?.weekly_steps_goal ?? 70000));
  const [reminderTimeInput, setReminderTimeInput] = useState(
    health?.notification_preferences?.reminder_time ?? "18:00",
  );
  const [confirmDeleteHistory, setConfirmDeleteHistory] = useState(false);
  const [healthNotice, setHealthNotice] = useState<string | null>(null);
  const notifCategories =
    Array.isArray(FITNESS_NOTIFICATION_CATEGORIES) ? FITNESS_NOTIFICATION_CATEGORIES : [];
  const notifPrefs = {
    ...(DEFAULT_ACTIVITY_NOTIFICATION_PREFS ?? {}),
    ...(health?.notification_preferences ?? {}),
  };
  const permStatuses = (p as any).permissionStatuses ?? {};
  const dataSources: Array<{ source_id: string; connected: boolean; permission_status: string }> =
    Array.isArray(health?.data_sources) && health.data_sources.length > 0
      ? health.data_sources
      : [
          { source_id: "device_pedometer", connected: permStatuses.motion === "granted", permission_status: permStatuses.motion ?? "undetermined" },
          { source_id: "health_kit", connected: permStatuses.health === "granted", permission_status: permStatuses.health ?? "unavailable" },
          { source_id: "health_connect", connected: permStatuses.health === "granted", permission_status: permStatuses.health ?? "unavailable" },
          { source_id: "gps_location", connected: permStatuses.location === "granted", permission_status: permStatuses.location ?? "unavailable" },
        ];

  const handleSaveHealthGoals = () => {
    const payload = {
      steps_goal: Math.max(1000, Math.min(100000, Math.round(Number(stepsGoalInput) || 10000))),
      distance_goal_km: Math.max(0.5, Math.min(50, Number(distanceGoalInput) || 5)),
      calories_goal: Math.max(50, Math.min(5000, Math.round(Number(caloriesGoalInput) || 300))),
      active_minutes_goal: Math.max(10, Math.min(300, Math.round(Number(minutesGoalInput) || 30))),
      weekly_active_days_goal: Math.max(1, Math.min(7, Math.round(Number(weeklyDaysInput) || 5))),
      weekly_steps_goal: Math.max(5000, Math.min(500000, Math.round(Number(weeklyStepsInput) || 70000))),
    };
    (p as any).saveGoals?.(payload);
    setHealthNotice("Daily & weekly goals saved and synced.");
  };

  const userName =
    p.profile?.member_name ?? p.user?.full_name ?? "Member";
  const userInitials = getInitials(userName, "MB");
  const userEmail =
    p.profile?.email ?? p.user?.email ?? "";
  const gymName =
    p.profile?.gym_name ?? p.user?.gym_name ?? "PulseFit";

  const handleBack = () => {
    if (p.navigation?.canGoBack?.()) {
      p.navigation.goBack();
    } else {
      p.navigation?.navigate?.("AppTabs", { screen: "MemberProfile" });
    }
  };

  const submit = () => {
    const parsed = changePasswordSchema.safeParse({
      old_password: p.oldPassword,
      new_password: p.newPassword,
    });
    const message = !p.oldPassword
      ? "Enter your current password."
      : !parsed.success
        ? parsed.error.issues[0]?.message
        : p.oldPassword === p.newPassword
          ? "Choose a different new password."
          : undefined;
    setError(message);
    if (!message && !p.changePassword.isPending) {
      p.submitPassword();
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "left", "right"]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.contentContainer,
          {
            paddingHorizontal: vp.horizontalPadding,
            paddingBottom: vp.safeBottomPadding + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ========================================================
            2. HEADER & NAVIGATION BAR
           ======================================================== */}
        <View style={styles.navBar}>
          <GlassSurface
            {...(GlassSurface !== View
              ? { variant: "regular", shape: "capsule", interactive: true }
              : {})}
            style={{ borderRadius: 999 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={handleBack}
              style={styles.navActionLeft}
            >
              <Ionicons name="chevron-back" size={20} color={palette.accent} />
              <Text style={styles.navActionText}>Back</Text>
            </Pressable>
          </GlassSurface>

          <Text accessibilityRole="header" style={styles.navTitle}>
            Settings
          </Text>

          <GlassSurface
            {...(GlassSurface !== View
              ? { variant: "tinted", shape: "capsule", interactive: true }
              : {})}
            style={{ borderRadius: 999 }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Done"
              onPress={handleBack}
              style={styles.navActionRight}
            >
              <Text style={styles.navActionText}>Done</Text>
            </Pressable>
          </GlassSurface>
        </View>

        {/* ========================================================
            3. USER PROFILE CARD HEADER
           ======================================================== */}
        <View style={styles.userProfileCard}>
          <LinearGradient
            colors={["#E91E63", "#E91E63"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.userAvatarGradient}
          >
            <Text style={styles.userAvatarInitials}>{userInitials}</Text>
          </LinearGradient>

          <View style={styles.userMetaCol}>
            <View style={styles.userNamePillRow}>
              <Text style={styles.userNameText} numberOfLines={1}>
                {userName}
              </Text>
              <View style={styles.proBadgePill}>
                <Text style={styles.proBadgePillText}>Pro</Text>
              </View>
            </View>
            <Text style={styles.userEmailText} numberOfLines={1}>
              {userEmail}
            </Text>
            <Text style={styles.userVerifiedPassText} numberOfLines={1}>
              {`${gymName} Member • Verified Pass`}
            </Text>
          </View>
        </View>

        {/* ========================================================
            4. SEGMENTED TAB NAVIGATION CONTROL
           ======================================================== */}
        <GlassSurface
          {...(GlassSurface !== View
            ? { variant: "regular", shape: "rounded", cornerRadius: 15, interactive: true }
            : {})}
          style={{ borderRadius: 15, marginBottom: 20 }}
        >
        <View style={styles.segmentedControlTrack}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "preferences" }}
            accessibilityLabel="Preferences"
            onPress={() => setActiveTab("preferences")}
            style={[
              styles.segmentItem,
              activeTab === "preferences" && styles.segmentItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentItemText,
                activeTab === "preferences" && styles.segmentItemTextActive,
              ]}
            >
              Preferences
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "health" }}
            accessibilityLabel="Health & Activity"
            onPress={() => setActiveTab("health")}
            style={[
              styles.segmentItem,
              activeTab === "health" && styles.segmentItemActive,
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.segmentItemText,
                activeTab === "health" && styles.segmentItemTextActive,
              ]}
            >
              Health
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "appearance" }}
            accessibilityLabel="Appearance"
            onPress={() => setActiveTab("appearance")}
            style={[
              styles.segmentItem,
              activeTab === "appearance" && styles.segmentItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentItemText,
                activeTab === "appearance" && styles.segmentItemTextActive,
              ]}
            >
              Appearance
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: activeTab === "security" }}
            accessibilityLabel="Security"
            onPress={() => setActiveTab("security")}
            style={[
              styles.segmentItem,
              activeTab === "security" && styles.segmentItemActive,
            ]}
          >
            <Text
              style={[
                styles.segmentItemText,
                activeTab === "security" && styles.segmentItemTextActive,
              ]}
            >
              Security
            </Text>
          </Pressable>
        </View>
        </GlassSurface>

        {/* ========================================================
            5. TAB CONTENT SPECIFICATIONS
           ======================================================== */}

        {/* --- TAB A: "PREFERENCES" --- */}
        {activeTab === "preferences" && (
          <View style={styles.tabSectionContainer}>
            <Text style={styles.sectionHeaderLabel}>SYSTEM PREFERENCES</Text>
            <View style={styles.groupedCard}>
              {/* Row 1: Notifications */}
              <View style={styles.settingRow}>
                <View style={styles.settingRowLeft}>
                  <Ionicons
                    name="notifications-outline"
                    size={22}
                    color={palette.accent}
                  />
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingTitle}>Notifications</Text>
                    <Text style={styles.settingDescription}>
                      Reminders and gym updates
                    </Text>
                  </View>
                </View>

                {/* Right-aligned Green iOS Toggle Switch */}
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: p.notifications }}
                  accessibilityLabel="Notifications"
                  onPress={() => p.setNotifications(!p.notifications)}
                  style={[
                    styles.iosToggleTrack,
                    p.notifications
                      ? styles.iosToggleTrackOn
                      : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      p.notifications
                        ? styles.iosToggleThumbOn
                        : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>

              <View style={styles.rowDivider} />

              {/* Row 2: Privacy */}
              <View style={styles.settingRow}>
                <View style={styles.settingRowLeft}>
                  <Ionicons name="eye-off-outline" size={22} color="#007AFF" />
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingTitle}>Privacy</Text>
                    <Text style={styles.settingDescription}>
                      Use display names in shared views
                    </Text>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: p.privacy }}
                  accessibilityLabel="Privacy"
                  onPress={() => p.setPrivacy(!p.privacy)}
                  style={[
                    styles.iosToggleTrack,
                    p.privacy
                      ? styles.iosToggleTrackOn
                      : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      p.privacy
                        ? styles.iosToggleThumbOn
                        : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>

              <View style={styles.rowDivider} />

              {/* Row 3: Apple Watch Auto-Sync */}
              <View style={styles.settingRow}>
                <View style={styles.settingRowLeft}>
                  <Ionicons name="watch-outline" size={22} color={palette.success} />
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingTitle}>
                      Apple Watch Auto-Sync
                    </Text>
                    <Text style={styles.settingDescription}>
                      Continuous background ring telemetry
                    </Text>
                  </View>
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: appleWatchSync }}
                  accessibilityLabel="Apple Watch Auto-Sync"
                  onPress={() => setAppleWatchSync((prev: boolean) => !prev)}
                  style={[
                    styles.iosToggleTrack,
                    appleWatchSync
                      ? styles.iosToggleTrackOn
                      : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      appleWatchSync
                        ? styles.iosToggleThumbOn
                        : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* --- TAB A2: "HEALTH & ACTIVITY" --- */}
        {activeTab === "health" && (
          <View style={styles.tabSectionContainer}>
            {/* 1. Edit Daily & Weekly Goals */}
            <Text style={styles.sectionHeaderLabel}>DAILY &amp; WEEKLY ACTIVITY GOALS</Text>
            <View style={styles.groupedCard}>
              <View style={styles.healthFormGrid}>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>DAILY STEPS</Text>
                  <TextInput
                    accessibilityLabel="Daily steps goal"
                    keyboardType="numeric"
                    value={stepsGoalInput}
                    onChangeText={setStepsGoalInput}
                    style={styles.healthNumberInput}
                  />
                </View>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>DISTANCE (KM)</Text>
                  <TextInput
                    accessibilityLabel="Daily distance goal"
                    keyboardType="decimal-pad"
                    value={distanceGoalInput}
                    onChangeText={setDistanceGoalInput}
                    style={styles.healthNumberInput}
                  />
                </View>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>ACTIVE KCAL</Text>
                  <TextInput
                    accessibilityLabel="Daily active calories goal"
                    keyboardType="numeric"
                    value={caloriesGoalInput}
                    onChangeText={setCaloriesGoalInput}
                    style={styles.healthNumberInput}
                  />
                </View>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>ACTIVE MIN</Text>
                  <TextInput
                    accessibilityLabel="Daily active minutes goal"
                    keyboardType="numeric"
                    value={minutesGoalInput}
                    onChangeText={setMinutesGoalInput}
                    style={styles.healthNumberInput}
                  />
                </View>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>WEEKLY DAYS (1-7)</Text>
                  <TextInput
                    accessibilityLabel="Weekly active days goal"
                    keyboardType="numeric"
                    value={weeklyDaysInput}
                    onChangeText={setWeeklyDaysInput}
                    style={styles.healthNumberInput}
                  />
                </View>
                <View style={styles.healthInputHalf}>
                  <Text style={styles.fieldLabelText}>WEEKLY STEPS</Text>
                  <TextInput
                    accessibilityLabel="Weekly steps goal"
                    keyboardType="numeric"
                    value={weeklyStepsInput}
                    onChangeText={setWeeklyStepsInput}
                    style={styles.healthNumberInput}
                  />
                </View>
              </View>
              <Text style={styles.healthPrivacyHint}>
                Suggested defaults are customizable. Updating goals never modifies previously recorded history.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save Daily and Weekly Goals"
                onPress={handleSaveHealthGoals}
                style={styles.healthPrimaryBtn}
              >
                <Text style={styles.healthPrimaryBtnText}>Save Activity Goals</Text>
              </Pressable>
            </View>

            {/* 2. Sensor & Location Permission Status + Connected Fitness Services */}
            <Text style={[styles.sectionHeaderLabel, { marginTop: 18 }]}>
              CONNECTED FITNESS SERVICES &amp; PERMISSIONS
            </Text>
            <View style={styles.groupedCard}>
              {[
                {
                  key: "motion",
                  label: "Motion & Step Sensor",
                  status: permStatuses.motion ?? "undetermined",
                  onAllow: () => void (p as any).requestMotionPermission?.(),
                },
                {
                  key: "health",
                  label: "Apple Health / Health Connect",
                  status: permStatuses.health ?? "unavailable",
                  onAllow: () => void (p as any).requestHealthPermission?.(),
                },
                {
                  key: "location",
                  label: "Location (Outdoor Workouts)",
                  status: permStatuses.location ?? "unavailable",
                  onAllow: () => void (p as any).requestLocationPermission?.(),
                },
                {
                  key: "bg_location",
                  label: "Background Location (Optional)",
                  status: permStatuses.backgroundLocation ?? "unavailable",
                  onAllow: () => void (p as any).requestBackgroundLocationPermission?.(),
                },
              ].map((perm, idx) => (
                <View key={perm.key}>
                  {idx > 0 ? <View style={styles.rowDivider} /> : null}
                  <View style={styles.settingRow}>
                    <View style={styles.settingTextCol}>
                      <Text style={styles.settingTitle}>{perm.label}</Text>
                      <Text style={styles.settingDescription}>{`Status: ${perm.status}`}</Text>
                    </View>
                    {perm.status === "granted" ? (
                      <View style={styles.healthBadgeGreen}>
                        <Text style={styles.healthBadgeGreenText}>Allowed</Text>
                      </View>
                    ) : perm.status === "denied" ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Open Settings for ${perm.label}`}
                        onPress={() => (p as any).openDeviceSettings?.()}
                        style={styles.healthActionPill}
                      >
                        <Text style={styles.healthActionPillText}>Settings</Text>
                      </Pressable>
                    ) : perm.status === "unavailable" ? (
                      perm.key === "health" && (p as any).openHealthPlatformSettings ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Open ${perm.label}`}
                          onPress={() => (p as any).openHealthPlatformSettings?.()}
                          style={styles.healthActionPill}
                        >
                          <Text style={styles.healthActionPillText}>Open</Text>
                        </Pressable>
                      ) : (
                        <Text style={styles.settingDescription}>Unavailable</Text>
                      )
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Allow ${perm.label}`}
                        onPress={perm.onAllow}
                        style={styles.healthActionPill}
                      >
                        <Text style={styles.healthActionPillText}>Allow</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              ))}

              <View style={styles.rowDivider} />

              {/* Disconnect Fitness Services */}
              {dataSources.map((src) => (
                <View key={src.source_id} style={styles.settingRow}>
                  <View style={styles.settingTextCol}>
                    <Text style={styles.settingTitle}>
                      {src.source_id === "health_kit"
                        ? "Apple Health"
                        : src.source_id === "health_connect"
                          ? "Android Health Connect"
                          : src.source_id === "gps_location"
                            ? "GPS Outdoor Tracking"
                            : "Device Step Counter"}
                    </Text>
                    <Text style={styles.settingDescription}>
                      {src.connected ? "Connected" : "Disconnected"}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Disconnect ${src.source_id}`}
                    onPress={() => {
                      (p as any).disconnectActivitySource?.mutate?.(src.source_id);
                      setHealthNotice(`Disconnected ${src.source_id.replace("_", " ")}.`);
                    }}
                    style={styles.healthOutlineDangerPill}
                  >
                    <Text style={styles.healthOutlineDangerText}>Disconnect</Text>
                  </Pressable>
                </View>
              ))}
            </View>

            {/* 3. Background Synchronization & Manual Sync */}
            <Text style={[styles.sectionHeaderLabel, { marginTop: 18 }]}>SYNCHRONIZATION</Text>
            <View style={styles.groupedCard}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Background Synchronization</Text>
                  <Text style={styles.settingDescription}>
                    Sync offline activity automatically when returning to PulseFit
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: Boolean(p.appleWatchSync) }}
                  accessibilityLabel="Background Synchronization"
                  onPress={() => p.setAppleWatchSync?.(!p.appleWatchSync)}
                  style={[
                    styles.iosToggleTrack,
                    p.appleWatchSync ? styles.iosToggleTrackOn : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      p.appleWatchSync ? styles.iosToggleThumbOn : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>

              <View style={styles.rowDivider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Manual Synchronization</Text>
                  <Text style={styles.settingDescription}>
                    {(p as any).manualSyncNotice ??
                      ((p as any).lastSyncedAt
                        ? `Last synced: ${String((p as any).lastSyncedAt).slice(0, 16).replace("T", " ")}`
                        : "Sync latest steps, distance & goals now")}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Manual Sync Activity"
                  onPress={() => void (p as any).triggerManualSync?.()}
                  style={styles.healthActionPill}
                >
                  <Text style={styles.healthActionPillText}>Sync Now</Text>
                </Pressable>
              </View>
            </View>

            {/* 4. Notification Preferences (All 9 Categories + Reminder Time) */}
            <Text style={[styles.sectionHeaderLabel, { marginTop: 18 }]}>
              FITNESS NOTIFICATION PREFERENCES
            </Text>
            <View style={styles.groupedCard}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Reminder Time (24h HH:MM)</Text>
                  <Text style={styles.settingDescription}>
                    Daily activity nudge time (respects quiet hours)
                  </Text>
                </View>
                <TextInput
                  accessibilityLabel="Daily reminder time"
                  value={reminderTimeInput}
                  onChangeText={setReminderTimeInput}
                  onEndEditing={() => {
                    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(reminderTimeInput)) {
                      (p as any).updateNotificationCategory?.({ reminder_time: reminderTimeInput });
                      setHealthNotice(`Reminder time set to ${reminderTimeInput}.`);
                    }
                  }}
                  style={styles.reminderTimeInput}
                />
              </View>

              {notifCategories.map((cat) => {
                const enabled = Boolean((notifPrefs as any)[cat.key]);
                return (
                  <View key={cat.key}>
                    <View style={styles.rowDivider} />
                    <View style={styles.settingRow}>
                      <View style={styles.settingTextCol}>
                        <Text style={styles.settingTitle}>{cat.title}</Text>
                        <Text style={styles.settingDescription}>{cat.description}</Text>
                      </View>
                      <Pressable
                        accessibilityRole="switch"
                        accessibilityState={{ checked: enabled }}
                        accessibilityLabel={cat.title}
                        onPress={() =>
                          (p as any).updateNotificationCategory?.({ [cat.key]: !enabled })
                        }
                        style={[
                          styles.iosToggleTrack,
                          enabled ? styles.iosToggleTrackOn : styles.iosToggleTrackOff,
                        ]}
                      >
                        <View
                          style={[
                            styles.iosToggleThumb,
                            enabled ? styles.iosToggleThumbOn : styles.iosToggleThumbOff,
                          ]}
                        />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* 5. Privacy Controls & Delete Activity History */}
            <Text style={[styles.sectionHeaderLabel, { marginTop: 18 }]}>
              HEALTH DATA PRIVACY &amp; CONTROLS
            </Text>
            <View style={styles.groupedCard}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Keep Health Data Private from Staff</Text>
                  <Text style={styles.settingDescription}>
                    Gym staff cannot read personal steps, distance, or health records without your consent
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: Boolean(p.privacy) }}
                  accessibilityLabel="Keep Health Data Private"
                  onPress={() => p.setPrivacy?.(!p.privacy)}
                  style={[
                    styles.iosToggleTrack,
                    p.privacy ? styles.iosToggleTrackOn : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      p.privacy ? styles.iosToggleThumbOn : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>

              <View style={styles.rowDivider} />

              <View style={styles.healthPrivacyBox}>
                <Text style={styles.healthPrivacyHint}>
                  Your personal steps, distance, workouts, and body metrics are scoped strictly to your
                  account and gym tenant. Operating system permission state is always authoritative.
                </Text>
              </View>

              <View style={styles.rowDivider} />

              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Delete Activity History</Text>
                  <Text style={styles.settingDescription}>
                    Permanently erase recorded daily activity snapshots from your account
                  </Text>
                </View>
                {confirmDeleteHistory ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Confirm Delete Activity History"
                    onPress={() => {
                      (p as any).deleteActivityHistory?.mutate?.();
                      setConfirmDeleteHistory(false);
                      setHealthNotice("Activity history deleted.");
                    }}
                    style={styles.healthDangerSolidBtn}
                  >
                    <Text style={styles.healthPrimaryBtnText}>Confirm</Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Delete Activity History"
                    onPress={() => setConfirmDeleteHistory(true)}
                    style={styles.healthOutlineDangerPill}
                  >
                    <Text style={styles.healthOutlineDangerText}>Delete</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {healthNotice ? (
              <Text accessibilityLiveRegion="polite" style={styles.successAlertText}>
                {healthNotice}
              </Text>
            ) : null}
          </View>
        )}

        {/* --- TAB B: "APPEARANCE" --- */}
        {activeTab === "appearance" && (
          <View style={styles.tabSectionContainer}>
            <Text style={styles.sectionHeaderLabel}>DISPLAY & APPEARANCE</Text>

            {/* Horizontal Side-by-Side Preview Cards */}
            <View style={styles.themePreviewRow}>
              {/* Light Card */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select light mode"
                onPress={() => p.setColorScheme("light")}
                style={[
                  styles.themePreviewCard,
                  !p.isDark && styles.themePreviewCardActive,
                ]}
              >
                <View style={styles.themeMockupBoxLight}>
                  <View style={styles.mockupHeaderLight} />
                  <View style={styles.mockupInputLight}>
                    <View style={styles.mockupInputDot} />
                  </View>
                  <View style={styles.mockupFooterRow}>
                    <View style={styles.mockupDashLight} />
                    <View style={styles.mockupDashLight} />
                  </View>
                </View>

                <View style={styles.radioControlRow}>
                  <View
                    style={[
                      styles.radioCircleOutline,
                      !p.isDark && styles.radioCircleOutlineActive,
                    ]}
                  >
                    {!p.isDark ? <View style={styles.radioInnerDot} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.radioLabelText,
                      !p.isDark && styles.radioLabelTextActive,
                    ]}
                  >
                    Light
                  </Text>
                </View>
              </Pressable>

              {/* Dark Card */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Select dark mode"
                onPress={() => p.setColorScheme("dark")}
                style={[
                  styles.themePreviewCard,
                  p.isDark && styles.themePreviewCardActive,
                ]}
              >
                <View style={styles.themeMockupBoxDark}>
                  <View style={styles.mockupHeaderDark} />
                  <View style={styles.mockupInputDark}>
                    <View style={styles.mockupInputDot} />
                  </View>
                  <View style={styles.mockupFooterRow}>
                    <View style={styles.mockupDashDark} />
                    <View style={styles.mockupDashDark} />
                  </View>
                </View>

                <View style={styles.radioControlRow}>
                  <View
                    style={[
                      styles.radioCircleOutline,
                      p.isDark && styles.radioCircleOutlineActive,
                    ]}
                  >
                    {p.isDark ? <View style={styles.radioInnerDot} /> : null}
                  </View>
                  <Text
                    style={[
                      styles.radioLabelText,
                      p.isDark && styles.radioLabelTextActive,
                    ]}
                  >
                    Dark
                  </Text>
                </View>
              </Pressable>
            </View>

            {/* Secondary Row Card: Dark Mode toggle */}
            <View style={[styles.groupedCard, { marginTop: 14 }]}>
              <View style={styles.settingRow}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Dark Mode</Text>
                  <Text style={styles.settingDescription}>
                    {p.isDark ? "Dark mode is on" : "Dark mode is off"}
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: p.isDark }}
                  accessibilityLabel="Dark Mode"
                  onPress={() =>
                    p.setColorScheme(p.isDark ? "light" : "dark")
                  }
                  style={[
                    styles.iosToggleTrack,
                    p.isDark
                      ? styles.iosToggleTrackOn
                      : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      p.isDark
                        ? styles.iosToggleThumbOn
                        : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* --- TAB C: "SECURITY" --- */}
        {activeTab === "security" && (
          <View style={styles.tabSectionContainer}>
            <Text style={styles.sectionHeaderLabel}>
              PASSWORD & AUTHENTICATION
            </Text>
            <View style={styles.groupedCard}>
              {/* 1. OLD PASSWORD */}
              <View style={styles.fieldBlock}>
                <Text style={styles.fieldLabelText}>OLD PASSWORD</Text>
                <View style={styles.inputFieldContainer}>
                  <TextInput
                    accessibilityLabel="Current password"
                    placeholder="Enter current password"
                    placeholderTextColor={palette.textTertiary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="off"
                    importantForAutofill="no"
                    secureTextEntry={!showOldPassword}
                    value={p.oldPassword}
                    onChangeText={p.setOldPassword}
                    style={styles.textInputBox}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showOldPassword ? "Hide password" : "Show password"
                    }
                    onPress={() => setShowOldPassword(!showOldPassword)}
                    style={styles.inputIconButton}
                  >
                    <Ionicons
                      name={showOldPassword ? "eye-outline" : "eye-off-outline"}
                      size={20}
                      color={palette.textSecondary}
                    />
                  </Pressable>
                </View>
              </View>

              {/* 2. NEW PASSWORD */}
              <View style={[styles.fieldBlock, { marginTop: 14 }]}>
                <Text style={styles.fieldLabelText}>NEW PASSWORD</Text>
                <View style={styles.inputFieldContainer}>
                  <TextInput
                    accessibilityLabel="New password"
                    placeholder="Enter new strong password"
                    placeholderTextColor={palette.textTertiary}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="new-password"
                    secureTextEntry={!showNewPassword}
                    value={p.newPassword}
                    onChangeText={p.setNewPassword}
                    style={styles.textInputBox}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showNewPassword ? "Hide password" : "Show password"
                    }
                    onPress={() => setShowNewPassword(!showNewPassword)}
                    style={styles.inputIconButton}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={20}
                      color={palette.textSecondary}
                    />
                  </Pressable>
                </View>
              </View>

              <View style={[styles.rowDivider, { marginVertical: 14 }]} />

              {/* 3. Face ID Authentication */}
              <View style={styles.settingRowWithoutPadding}>
                <View style={styles.settingTextCol}>
                  <Text style={styles.settingTitle}>Face ID Authentication</Text>
                  <Text style={styles.settingDescription}>
                    Unlock turnstile pass with Face ID
                  </Text>
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: faceIdAuth }}
                  accessibilityLabel="Face ID Authentication"
                  onPress={() => setFaceIdAuth((prev: boolean) => !prev)}
                  style={[
                    styles.iosToggleTrack,
                    faceIdAuth
                      ? styles.iosToggleTrackOn
                      : styles.iosToggleTrackOff,
                  ]}
                >
                  <View
                    style={[
                      styles.iosToggleThumb,
                      faceIdAuth
                        ? styles.iosToggleThumbOn
                        : styles.iosToggleThumbOff,
                    ]}
                  />
                </Pressable>
              </View>

              {/* Feedback Alert Banners */}
              {error || p.changePassword.error ? (
                <Text
                  accessibilityRole="alert"
                  style={styles.errorAlertText}
                >
                  {error ?? getApiErrorMessage(p.changePassword.error)}
                </Text>
              ) : null}
              {p.changePassword.data && !p.changePassword.error ? (
                <Text
                  accessibilityLiveRegion="polite"
                  style={styles.successAlertText}
                >
                  {p.changePassword.data.message}
                </Text>
              ) : null}

              {/* 4. Primary Button: Solid Crimson Filled Button */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  disabled: p.changePassword.isPending,
                  busy: p.changePassword.isPending,
                }}
                disabled={p.changePassword.isPending}
                onPress={submit}
                style={[
                  styles.changePasswordPrimaryBtn,
                  p.changePassword.isPending && { opacity: 0.6 },
                ]}
              >
                {p.changePassword.isPending ? (
                  <ActivityIndicator color={palette.white} />
                ) : (
                  <>
                    <Ionicons name="key-outline" size={20} color={palette.white} />
                    <Text style={styles.changePasswordPrimaryBtnText}>
                      Change Password
                    </Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>
        )}

        {/* ========================================================
            6. SHARED FOOTER ACTIONS (Rendered on all 3 tabs)
           ======================================================== */}
        <View style={styles.footerActionsContainer}>
          {/* Secondary Button: Return to Dashboard */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Return to Dashboard"
            onPress={handleBack}
            style={styles.returnDashboardBtn}
          >
            <Ionicons name="speedometer-outline" size={20} color={palette.link} />
            <Text style={styles.returnDashboardBtnText}>
              Return to Dashboard
            </Text>
          </Pressable>

          {/* Danger Action Button: Log Out */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Log Out of ${gymName}`}
            accessibilityState={{
              disabled: p.logout.isPending,
              busy: p.logout.isPending,
            }}
            disabled={p.logout.isPending}
            onPress={() => requestLogoutConfirmation(() => p.logout.mutate())}
            style={styles.dangerLogoutBtn}
          >
            {p.logout.isPending ? (
              <ActivityIndicator color={palette.error} />
            ) : (
              <>
                <Ionicons name="log-out-outline" size={20} color={palette.error} />
                <Text style={styles.dangerLogoutBtnText}>Log Out</Text>
              </>
            )}
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const cachedSettingsStyles: Partial<Record<"light" | "dark", ReturnType<typeof createStyles>>> = {};
function getMemberSettingsStyles(isDark: boolean) {
  const key = isDark ? "dark" : "light";
  if (!cachedSettingsStyles[key]) {
    cachedSettingsStyles[key] = createStyles(getMobileSemanticPalette(isDark));
  }
  return cachedSettingsStyles[key]!;
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: p.background,
  },
  scroll: {
    flex: 1,
    backgroundColor: p.background,
  },
  contentContainer: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 44,
    width: "100%",
    maxWidth: 600,
    alignSelf: "center",
  },
  navBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
    marginBottom: 12,
    minHeight: 44,
  },
  navActionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 12,
    minHeight: 44,
    justifyContent: "center",
  },
  navActionRight: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
    minHeight: 44,
  },
  navActionText: {
    color: p.accent,
    fontSize: 15.5,
    fontWeight: "600",
  },
  navTitle: {
    color: p.textPrimary,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  userProfileCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 14,
  },
  userAvatarGradient: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  userAvatarInitials: {
    color: p.white,
    fontSize: 18,
    fontWeight: "700",
  },
  userMetaCol: {
    flex: 1,
    gap: 3,
  },
  userNamePillRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  userNameText: {
    color: p.textPrimary,
    fontSize: 17,
    fontWeight: "700",
  },
  proBadgePill: {
    backgroundColor: p.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  proBadgePillText: {
    color: p.accent,
    fontSize: 11,
    fontWeight: "700",
  },
  userEmailText: {
    color: p.textSecondary,
    fontSize: 13.5,
  },
  userVerifiedPassText: {
    color: p.success,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  segmentedControlTrack: {
    flexDirection: "row",
    padding: 4,
    gap: 4,
    minHeight: 48,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
    minHeight: 40,
  },
  segmentItemActive: {
    backgroundColor: p.isDark ? "rgba(255,255,255,0.14)" : p.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
  },
  segmentItemText: {
    color: p.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
  segmentItemTextActive: {
    color: p.textPrimary,
    fontWeight: "700",
  },
  tabSectionContainer: {
    marginBottom: 16,
  },
  sectionHeaderLabel: {
    color: p.textSecondary,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.7,
    marginBottom: 10,
    marginLeft: 4,
  },
  groupedCard: {
    backgroundColor: p.surface,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 16,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: p.hairline,
  },
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    minHeight: 52,
  },
  settingRowWithoutPadding: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
    minHeight: 48,
  },
  settingRowLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    flex: 1,
  },
  settingTextCol: {
    flex: 1,
    gap: 3,
  },
  settingTitle: {
    color: p.textPrimary,
    fontSize: 15.5,
    fontWeight: "600",
  },
  settingDescription: {
    color: p.textSecondary,
    fontSize: 12.5,
  },
  iosToggleTrack: {
    width: 50,
    height: 30,
    borderRadius: 15,
    padding: 2,
    justifyContent: "center",
  },
  iosToggleTrackOn: {
    backgroundColor: p.success,
  },
  iosToggleTrackOff: {
    backgroundColor: p.track,
  },
  iosToggleThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: p.white,
  },
  iosToggleThumbOn: {
    alignSelf: "flex-end",
  },
  iosToggleThumbOff: {
    alignSelf: "flex-start",
  },
  themePreviewRow: {
    flexDirection: "row",
    gap: 12,
  },
  themePreviewCard: {
    flex: 1,
    backgroundColor: p.surface,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: p.border,
    padding: 12,
    alignItems: "center",
    minHeight: 120,
  },
  themePreviewCardActive: {
    borderColor: p.accent,
  },
  themeMockupBoxLight: {
    width: "100%",
    height: 74,
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.08)",
    padding: 8,
    justifyContent: "space-between",
  },
  mockupHeaderLight: {
    width: "40%",
    height: 8,
    borderRadius: 4,
    backgroundColor: "#F2F2F7",
  },
  mockupInputLight: {
    width: "100%",
    height: 22,
    borderRadius: 6,
    backgroundColor: "#F2F2F7",
    justifyContent: "center",
    paddingLeft: 6,
  },
  mockupInputDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: p.accent,
  },
  mockupFooterRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 4,
  },
  mockupDashLight: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#F2F2F7",
  },
  themeMockupBoxDark: {
    width: "100%",
    height: 74,
    backgroundColor: "#000000",
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.12)",
    padding: 8,
    justifyContent: "space-between",
  },
  mockupHeaderDark: {
    width: "40%",
    height: 8,
    borderRadius: 4,
    backgroundColor: "#1C1C1E",
  },
  mockupInputDark: {
    width: "100%",
    height: 22,
    borderRadius: 6,
    backgroundColor: "#1C1C1E",
    justifyContent: "center",
    paddingLeft: 6,
  },
  mockupDashDark: {
    width: 14,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#1C1C1E",
  },
  radioControlRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 10,
    minHeight: 24,
  },
  radioCircleOutline: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: p.textSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  radioCircleOutlineActive: {
    borderColor: p.accent,
  },
  radioInnerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: p.accent,
  },
  radioLabelText: {
    color: p.textSecondary,
    fontSize: 13.5,
    fontWeight: "500",
  },
  radioLabelTextActive: {
    color: p.textPrimary,
    fontWeight: "700",
  },
  fieldBlock: {
    gap: 6,
  },
  fieldLabelText: {
    color: p.textSecondary,
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  inputFieldContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: p.surfaceInset,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingHorizontal: 14,
    minHeight: 50,
  },
  textInputBox: {
    flex: 1,
    color: p.textPrimary,
    fontSize: 15.5,
    paddingVertical: 10,
    minHeight: 44,
  },
  inputIconButton: {
    padding: 8,
    minHeight: 44,
    minWidth: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  changePasswordPrimaryBtn: {
    backgroundColor: p.accent,
    borderRadius: 999,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 18,
  },
  changePasswordPrimaryBtnText: {
    color: p.white,
    fontSize: 16,
    fontWeight: "700",
  },
  errorAlertText: {
    color: p.error,
    fontSize: 13,
    marginTop: 10,
    textAlign: "center",
  },
  successAlertText: {
    color: p.success,
    fontSize: 13,
    marginTop: 10,
    textAlign: "center",
  },
  footerActionsContainer: {
    gap: 12,
    marginTop: 12,
  },
  returnDashboardBtn: {
    backgroundColor: p.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  returnDashboardBtnText: {
    color: p.textPrimary,
    fontSize: 15.5,
    fontWeight: "600",
  },
  dangerLogoutBtn: {
    backgroundColor: p.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: p.errorBorder,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dangerLogoutBtnText: {
    color: p.error,
    fontSize: 15.5,
    fontWeight: "600",
  },
  healthFormGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    padding: 14,
  },
  healthInputHalf: {
    width: "47%",
    gap: 4,
  },
  healthNumberInput: {
    backgroundColor: p.surfaceInset,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    color: p.textPrimary,
    fontSize: 14,
    fontWeight: "600",
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 40,
  },
  healthPrimaryBtn: {
    backgroundColor: "#E91E63",
    borderRadius: 12,
    minHeight: 44,
    marginHorizontal: 14,
    marginBottom: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  healthPrimaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  healthPrivacyBox: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  healthPrivacyHint: {
    color: p.textSecondary,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  healthBadgeGreen: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
  },
  healthBadgeGreenText: {
    color: "#34C759",
    fontSize: 12,
    fontWeight: "700",
  },
  healthActionPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "rgba(0, 122, 255, 0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  healthActionPillText: {
    color: "#007AFF",
    fontSize: 12.5,
    fontWeight: "700",
  },
  healthOutlineDangerPill: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#FF3B30",
    alignItems: "center",
    justifyContent: "center",
  },
  healthOutlineDangerText: {
    color: "#FF3B30",
    fontSize: 12,
    fontWeight: "700",
  },
  healthDangerSolidBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 999,
    backgroundColor: "#FF3B30",
    alignItems: "center",
    justifyContent: "center",
  },
  reminderTimeInput: {
    width: 76,
    minHeight: 38,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    backgroundColor: p.surfaceInset,
    color: p.textPrimary,
    textAlign: "center",
    fontSize: 13.5,
    fontWeight: "700",
  },
  });
