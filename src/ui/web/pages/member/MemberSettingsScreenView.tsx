import { getMemberC, darkThemeColors } from "../../../../theme/colors";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import * as React from "react";
import { useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  Switch,
  StyleSheet,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { useMemberSettingsScreenPresentation } from "../../../../screens/member/MemberFeatureScreens";
import { requestLogoutConfirmation } from "../../../../utils/logoutConfirmation";
import { getApiErrorMessage } from "../../../../services/api/client";
import {
  DEFAULT_ACTIVITY_NOTIFICATION_PREFS,
  FITNESS_NOTIFICATION_CATEGORIES,
} from "../../../../services/activityNotifications";

type MemberPalette = ReturnType<typeof getMemberC>;

export function MemberSettingsScreenView({
  model,
}: {
  model: ReturnType<typeof useMemberSettingsScreenPresentation>;
}): React.ReactNode {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const themeIsDark = theme?.isDark ?? true;
  const C = useMemo(() => getMemberC(theme?.colors ?? darkThemeColors), [theme?.colors]);
  const s = useMemo(() => createStyles(C, themeIsDark), [C, themeIsDark]);
  const switchFalseTrack = themeIsDark ? "#2C2C2E" : "#D1D1D6";
  const switchFalseThumb = themeIsDark ? "#F2F2F7" : "#FFFFFF";

  const { width } = useWindowDimensions();
  const [section, setSection] = useState<"Preferences" | "Health & Activity" | "Appearance" | "Security">("Preferences");
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [stepsGoalInput, setStepsGoalInput] = useState("10000");
  const [distanceGoalInput, setDistanceGoalInput] = useState("5");
  const [caloriesGoalInput, setCaloriesGoalInput] = useState("300");
  const [minutesGoalInput, setMinutesGoalInput] = useState("30");
  const [weeklyDaysInput, setWeeklyDaysInput] = useState("5");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [healthMessage, setHealthMessage] = useState<string | null>(null);

  if (model == null) return null;
  if (typeof model !== "object" || !("kind" in model)) return model;
  if (model.kind !== "view1") return null;

  const {
    oldPassword,
    setOldPassword,
    newPassword,
    setNewPassword,
    changePassword,
    submitPassword,
    notifications,
    setNotifications,
    privacy,
    setPrivacy,
    isDark,
    setColorScheme,
    navigation,
    logout,
  } = model.props;

  const handleBack = () => {
    if (navigation?.canGoBack?.()) {
      navigation.goBack();
    } else {
      navigation?.navigate?.("AppTabs", { screen: "MemberHome" });
    }
  };

  const isDesktop = width >= 1024;

  return (
    <View style={s.root}>
      <ScrollView
        style={s.scrollView}
        contentContainerStyle={s.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* ── SUBHEADER ── */}
        <View style={s.subheader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={handleBack}
            style={s.backBtn}
          >
            <Ionicons name="chevron-back" size={18} color={C.inkSoft} />
          </Pressable>
          <View style={s.subheaderInfo}>
            <Text style={s.pageTitle}>Settings</Text>
            <Text style={s.pageSubtitle}>
              Manage your account and preferences
            </Text>
          </View>
        </View>

        {/* ── TWO COLUMN LAYOUT ── */}
        <View
          style={[
            s.mainLayout,
            { flexDirection: isDesktop ? "row" : "column" },
          ]}
        >
          {/* ── LEFT COLUMN: YOUR ACCOUNT ── */}
          <View
            style={[
              s.leftCol,
              { width: isDesktop ? 220 : "100%", marginBottom: isDesktop ? 0 : 16 },
            ]}
          >
            <Text style={s.accountTitle}>YOUR ACCOUNT</Text>

            <View style={s.navGroup}>
              {/* Preferences Tab */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: section === "Preferences" }}
                onPress={() => setSection("Preferences")}
                style={[
                  s.navBtn,
                  section === "Preferences" ? s.navBtnActive : s.navBtnInactive,
                ]}
              >
                <Ionicons
                  name="options-outline"
                  size={18}
                  color={section === "Preferences" ? C.primary : C.muted}
                />
                <Text
                  style={[
                    s.navBtnText,
                    section === "Preferences"
                      ? s.navBtnTextActive
                      : s.navBtnTextInactive,
                  ]}
                >
                  Preferences
                </Text>
              </Pressable>

              {/* Health & Activity Tab */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: section === "Health & Activity" }}
                onPress={() => setSection("Health & Activity")}
                style={[
                  s.navBtn,
                  section === "Health & Activity" ? s.navBtnActive : s.navBtnInactive,
                ]}
              >
                <Ionicons
                  name="fitness-outline"
                  size={18}
                  color={section === "Health & Activity" ? C.primary : C.muted}
                />
                <Text
                  style={[
                    s.navBtnText,
                    section === "Health & Activity"
                      ? s.navBtnTextActive
                      : s.navBtnTextInactive,
                  ]}
                >
                  Health &amp; Activity
                </Text>
              </Pressable>

              {/* Appearance Tab */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: section === "Appearance" }}
                onPress={() => setSection("Appearance")}
                style={[
                  s.navBtn,
                  section === "Appearance" ? s.navBtnActive : s.navBtnInactive,
                ]}
              >
                <Ionicons
                  name="color-palette-outline"
                  size={18}
                  color={section === "Appearance" ? C.primary : C.muted}
                />
                <Text
                  style={[
                    s.navBtnText,
                    section === "Appearance"
                      ? s.navBtnTextActive
                      : s.navBtnTextInactive,
                  ]}
                >
                  Appearance
                </Text>
              </Pressable>

              {/* Security Tab */}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: section === "Security" }}
                onPress={() => setSection("Security")}
                style={[
                  s.navBtn,
                  section === "Security" ? s.navBtnActive : s.navBtnInactive,
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={section === "Security" ? C.primary : C.muted}
                />
                <Text
                  style={[
                    s.navBtnText,
                    section === "Security"
                      ? s.navBtnTextActive
                      : s.navBtnTextInactive,
                  ]}
                >
                  Security
                </Text>
              </Pressable>
            </View>
          </View>

          {/* ── RIGHT COLUMN: ACTIVE TAB CONTENT ── */}
          <View style={s.rightCol}>
            <Text style={s.sectionHeaderTitle}>{section}</Text>

            {/* TAB: PREFERENCES */}
            {section === "Preferences" && (
              <View style={s.tabSection}>
                {/* Notifications Row */}
                <View style={s.settingRow}>
                  <View style={s.settingRowMeta}>
                    <Text style={s.settingRowTitle}>Notifications</Text>
                    <Text style={s.settingRowSub}>
                      Reminders and gym updates
                    </Text>
                  </View>
                  <Switch
                    value={notifications}
                    onValueChange={setNotifications}
                    trackColor={{ true: C.teal, false: switchFalseTrack }}
                    thumbColor={notifications ? C.primary : switchFalseThumb}
                    ios_backgroundColor={switchFalseTrack}
                  />
                </View>

                {/* Privacy Row */}
                <View style={s.settingRow}>
                  <View style={s.settingRowMeta}>
                    <Text style={s.settingRowTitle}>Privacy</Text>
                    <Text style={s.settingRowSub}>
                      Use display names in shared views
                    </Text>
                  </View>
                  <Switch
                    value={privacy}
                    onValueChange={setPrivacy}
                    trackColor={{ true: C.teal, false: switchFalseTrack }}
                    thumbColor={privacy ? C.primary : switchFalseThumb}
                    ios_backgroundColor={switchFalseTrack}
                  />
                </View>
              </View>
            )}

            {/* TAB: HEALTH & ACTIVITY */}
            {section === "Health & Activity" && (() => {
              const mp = model.props as any;
              const notifPrefs = {
                ...DEFAULT_ACTIVITY_NOTIFICATION_PREFS,
                ...(mp.healthSettings?.notification_preferences ?? {}),
              };
              return (
                <View style={s.tabSection}>
                  <View style={s.securityCard}>
                    <Text style={s.securityCardTitle}>Daily &amp; Weekly Activity Goals</Text>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Daily Steps Goal</Text>
                      <TextInput
                        value={stepsGoalInput}
                        onChangeText={setStepsGoalInput}
                        keyboardType="numeric"
                        style={s.textInputField}
                      />
                    </View>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Daily Distance Goal (km)</Text>
                      <TextInput
                        value={distanceGoalInput}
                        onChangeText={setDistanceGoalInput}
                        keyboardType="decimal-pad"
                        style={s.textInputField}
                      />
                    </View>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Daily Active Calories Burn (kcal)</Text>
                      <TextInput
                        value={caloriesGoalInput}
                        onChangeText={setCaloriesGoalInput}
                        keyboardType="numeric"
                        style={s.textInputField}
                      />
                    </View>
                    <View style={s.fieldGroup}>
                      <Text style={s.fieldLabel}>Daily Active Minutes / Weekly Active Days</Text>
                      <View style={{ flexDirection: "row", gap: 10 }}>
                        <TextInput
                          value={minutesGoalInput}
                          onChangeText={setMinutesGoalInput}
                          keyboardType="numeric"
                          style={[s.textInputField, { flex: 1 }]}
                        />
                        <TextInput
                          value={weeklyDaysInput}
                          onChangeText={setWeeklyDaysInput}
                          keyboardType="numeric"
                          style={[s.textInputField, { flex: 1 }]}
                        />
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        mp.saveGoals?.({
                          steps_goal: Math.max(1000, Math.min(100000, Math.round(Number(stepsGoalInput) || 10000))),
                          distance_goal_km: Math.max(0.5, Math.min(50, Number(distanceGoalInput) || 5)),
                          calories_goal: Math.max(50, Math.min(5000, Math.round(Number(caloriesGoalInput) || 300))),
                          active_minutes_goal: Math.max(10, Math.min(300, Math.round(Number(minutesGoalInput) || 30))),
                          weekly_active_days_goal: Math.max(1, Math.min(7, Math.round(Number(weeklyDaysInput) || 5))),
                        });
                        setHealthMessage("Daily and weekly goals saved across all devices.");
                      }}
                      style={s.changePasswordBtn}
                    >
                      <Text style={s.changePasswordBtnText}>Save Activity Goals</Text>
                    </Pressable>
                  </View>

                  <View style={s.securityCard}>
                    <Text style={s.securityCardTitle}>Notification Categories</Text>
                    {FITNESS_NOTIFICATION_CATEGORIES.map((cat) => {
                      const checked = Boolean((notifPrefs as any)[cat.key]);
                      return (
                        <View key={cat.key} style={s.settingRow}>
                          <View style={s.settingRowMeta}>
                            <Text style={s.settingRowTitle}>{cat.title}</Text>
                            <Text style={s.settingRowSub}>{cat.description}</Text>
                          </View>
                          <Switch
                            value={checked}
                            onValueChange={(val) => mp.updateNotificationCategory?.({ [cat.key]: val })}
                            trackColor={{ true: C.teal, false: switchFalseTrack }}
                            thumbColor={checked ? C.primary : switchFalseThumb}
                            ios_backgroundColor={switchFalseTrack}
                          />
                        </View>
                      );
                    })}
                  </View>

                  <View style={s.securityCard}>
                    <Text style={s.securityCardTitle}>Sync, Privacy &amp; Data Controls</Text>
                    <Text style={s.settingRowSub}>
                      Web displays synchronized records from your PulseFit mobile app. Hardware step and health permissions are controlled directly on your phone.
                    </Text>
                    <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          void mp.triggerManualSync?.();
                          setHealthMessage("Refreshed synchronized activity data.");
                        }}
                        style={[s.changePasswordBtn, { flex: 1 }]}
                      >
                        <Text style={s.changePasswordBtnText}>Refresh Synced Data</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          if (!confirmDelete) {
                            setConfirmDelete(true);
                          } else {
                            mp.deleteActivityHistory?.mutate?.();
                            setConfirmDelete(false);
                            setHealthMessage("Recorded activity history deleted.");
                          }
                        }}
                        style={[s.changePasswordBtn, { flex: 1, backgroundColor: "#FF3B30" }]}
                      >
                        <Text style={s.changePasswordBtnText}>
                          {confirmDelete ? "Confirm Delete History" : "Delete Activity History"}
                        </Text>
                      </Pressable>
                    </View>
                    {healthMessage ? <Text style={[s.settingRowSub, { marginTop: 8 }]}>{healthMessage}</Text> : null}
                  </View>
                </View>
              );
            })()}

            {/* TAB: APPEARANCE */}
            {section === "Appearance" && (
              <View style={s.tabSection}>
                {/* Dark mode Row */}
                <View style={s.settingRow}>
                  <View style={s.settingRowMeta}>
                    <Text style={s.settingRowTitle}>Dark mode</Text>
                    <Text style={s.settingRowSub}>
                      {isDark ? "Dark mode is on" : "Light mode is on"}
                    </Text>
                  </View>
                  <Switch
                    value={isDark}
                    onValueChange={(enabled) =>
                      setColorScheme(enabled ? "dark" : "light")
                    }
                    trackColor={{ true: C.green, false: switchFalseTrack }}
                    thumbColor={isDark ? "#FFFFFF" : switchFalseThumb}
                    ios_backgroundColor={switchFalseTrack}
                  />
                </View>
              </View>
            )}

            {/* TAB: SECURITY */}
            {section === "Security" && (
              <View style={s.tabSection}>
                <View style={s.securityCard}>
                  <Text style={s.securityCardTitle}>Security</Text>

                  {/* Old password */}
                  <View style={s.fieldGroup}>
                    <Text style={s.fieldLabel}>Old password</Text>
                    <View style={s.inputContainer}>
                      <TextInput
                        value={oldPassword}
                        onChangeText={setOldPassword}
                        secureTextEntry={!showOldPassword}
                        placeholder="Enter old password"
                        placeholderTextColor={C.muted}
                        style={s.textInputField}
                      />
                      <Pressable
                        onPress={() => setShowOldPassword((v) => !v)}
                        style={s.inputIconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Toggle old password visibility"
                      >
                        <Ionicons
                          name={showOldPassword ? "eye-off-outline" : "lock-closed-outline"}
                          size={18}
                          color={C.muted}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {/* New password */}
                  <View style={s.fieldGroup}>
                    <Text style={s.fieldLabel}>New password</Text>
                    <View style={s.inputContainer}>
                      <TextInput
                        value={newPassword}
                        onChangeText={setNewPassword}
                        secureTextEntry={!showNewPassword}
                        placeholder="Enter new password"
                        placeholderTextColor={C.muted}
                        style={s.textInputField}
                      />
                      <Pressable
                        onPress={() => setShowNewPassword((v) => !v)}
                        style={s.inputIconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Toggle new password visibility"
                      >
                        <Ionicons
                          name={showNewPassword ? "eye-off-outline" : "lock-closed-outline"}
                          size={18}
                          color={C.muted}
                        />
                      </Pressable>
                    </View>
                  </View>

                  {/* Change Password Button */}
                  <Pressable
                    onPress={submitPassword}
                    disabled={changePassword.isPending}
                    accessibilityRole="button"
                    style={s.changePasswordBtn}
                  >
                    {changePassword.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Ionicons name="key-outline" size={16} color="#FFFFFF" />
                        <Text style={s.changePasswordBtnText}>Change Password</Text>
                      </>
                    )}
                  </Pressable>

                  {/* Error / Success Feedback */}
                  {changePassword.error && (
                    <View style={s.feedbackError}>
                      <Ionicons name="alert-circle-outline" size={16} color={C.primary} />
                      <Text style={s.feedbackErrorText}>
                        {getApiErrorMessage(changePassword.error)}
                      </Text>
                    </View>
                  )}
                  {changePassword.data?.message && (
                    <View style={s.feedbackSuccess}>
                      <Ionicons name="checkmark-circle-outline" size={16} color={C.green} />
                      <Text style={s.feedbackSuccessText}>
                        {changePassword.data.message}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* ── BOTTOM ACTION BUTTONS: DASHBOARD & LOGOUT ── */}
            <View style={s.actionRow}>
              {/* Dashboard Button */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Go to dashboard"
                onPress={() =>
                  navigation?.navigate?.("AppTabs", { screen: "MemberHome" })
                }
                style={s.dashboardBtn}
              >
                <Ionicons name="speedometer-outline" size={18} color={C.ink} />
                <Text style={s.dashboardBtnText}>Dashboard</Text>
              </Pressable>

              {/* Logout Button */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Logout"
                onPress={() => requestLogoutConfirmation(() => logout.mutate())}
                style={s.logoutBtn}
              >
                <Ionicons name="log-out-outline" size={18} color="#FFFFFF" />
                <Text style={s.logoutBtnText}>Logout</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </ScrollView>

    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
function createStyles(C: MemberPalette, isDark: boolean) {
  const insetBg = isDark ? "rgba(255, 255, 255, 0.05)" : "#F2F2F7";

  return StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: C.bg,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    padding: 24,
    paddingBottom: 90,
  },

  // Subheader
  subheader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginBottom: 24,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.cardBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  subheaderInfo: {
    gap: 2,
  },
  pageTitle: {
    color: C.ink,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  pageSubtitle: {
    color: C.muted,
    fontSize: 13,
  },

  // Main Layout
  mainLayout: {
    gap: 32,
    alignItems: "flex-start",
  },

  // Left Column
  leftCol: {
    gap: 10,
  },
  accountTitle: {
    color: C.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  navGroup: {
    gap: 6,
  },
  navBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  navBtnActive: {
    backgroundColor: C.navActiveBg,
  },
  navBtnInactive: {
    backgroundColor: "transparent",
  },
  navBtnText: {
    fontSize: 14,
  },
  navBtnTextActive: {
    color: C.ink,
    fontWeight: "700",
  },
  navBtnTextInactive: {
    color: C.muted,
    fontWeight: "500",
  },

  // Right Column
  rightCol: {
    flex: 1,
    minWidth: 0,
    gap: 18,
    maxWidth: 720,
  },
  sectionHeaderTitle: {
    color: C.ink,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: -0.3,
  },
  tabSection: {
    gap: 12,
  },

  // Setting Rows (Preferences / Appearance)
  settingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.cardBorder,
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 16,
  },
  settingRowMeta: {
    flex: 1,
    gap: 3,
  },
  settingRowTitle: {
    color: C.ink,
    fontSize: 15,
    fontWeight: "700",
  },
  settingRowSub: {
    color: C.muted,
    fontSize: 12,
  },

  // Security Card
  securityCard: {
    backgroundColor: C.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.cardBorder,
    padding: 24,
    gap: 18,
  },
  securityCardTitle: {
    color: C.ink,
    fontSize: 16,
    fontWeight: "700",
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    color: C.inkSoft,
    fontSize: 13,
    fontWeight: "500",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: insetBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.cardBorder,
    paddingHorizontal: 14,
    height: 48,
  },
  textInputField: {
    flex: 1,
    color: C.ink,
    fontSize: 14,
    padding: 0,
  },
  inputIconBtn: {
    padding: 4,
  },
  changePasswordBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingVertical: 14,
    marginTop: 4,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  changePasswordBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
  feedbackError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 59, 48, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.14)",
    borderRadius: 10,
    padding: 12,
  },
  feedbackErrorText: {
    color: C.primary,
    fontSize: 13,
  },
  feedbackSuccess: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(52, 199, 89, 0.14)",
    borderWidth: 1,
    borderColor: "rgba(52, 199, 89, 0.14)",
    borderRadius: 10,
    padding: 12,
  },
  feedbackSuccessText: {
    color: C.green,
    fontSize: 13,
  },

  // Bottom Action Row
  actionRow: {
    flexDirection: "row",
    gap: 14,
    marginTop: 10,
  },
  dashboardBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.cardBorder,
    paddingVertical: 14,
  },
  dashboardBtnText: {
    color: C.ink,
    fontSize: 14,
    fontWeight: "600",
  },
  logoutBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingVertical: 14,
  },
  logoutBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },
});
}

