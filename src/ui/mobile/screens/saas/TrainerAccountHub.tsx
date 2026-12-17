import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Controller } from "react-hook-form";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import type * as React from "react";

import { useAppTheme } from "../../../../theme/AppThemeProvider";
import { ALPHA } from "../../../../theme/colors";
import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import { getMobileGlassTokens } from "../../theme/theme";
import { getApiErrorMessage } from "../../../../services/api/client";
import { requestLogoutConfirmation } from "../../../../utils/logoutConfirmation";
import { formatDate, initials } from "../../../../utils/formatters";
import type { useOwnerSettingsHubPresentation } from "../../../../screens/saas/SettingsScreen";

type TrainerSection = "hub" | "my_profile" | "ratings" | "security" | "notifications" | "preferences";

function normalizeTrainerSection(value?: string): TrainerSection {
  if (value === "account" || value === "my_profile") return "my_profile";
  if (value === "ratings") return "ratings";
  if (value === "security") return "security";
  if (value === "notifications") return "notifications";
  if (value === "preferences") return "preferences";
  return "hub";
}

export function TrainerAccountHub({
  model,
}: {
  model: ReturnType<typeof useOwnerSettingsHubPresentation>;
}): React.JSX.Element | null {
  if (model == null || typeof model !== "object" || !("kind" in model)) return null;

  const {
    navigation,
    route,
    control,
    errors,
    changePassword,
    submitPasswordChange,
    logout,
    user,
    gymQuery,
    trainerProfileQuery,
    trainerFeedbackQuery,
    updateTrainerProfileMutation,
    securityEventsQuery,
    notificationPrefsQuery,
    updateProfileMutation,
    revokeSessionsMutation,
    updateNotificationPrefMutation,
    themeMode,
    setThemeMode,
  } = model.props;

  const { colors, isDark } = useAppTheme();
  const glass = getMobileGlassTokens(isDark);
  const scrollViewRef = useRef<any>(null);
  const [section, setSection] = useState<TrainerSection>(normalizeTrainerSection(route?.params?.view));
  const [banner, setBanner] = useState<{ text: string; tone: "success" | "error" | "info" } | null>(null);

  const trainer = trainerProfileQuery?.data;
  const feedback = trainerFeedbackQuery?.data;
  const gymData = gymQuery?.data;
  const securityEvents = securityEventsQuery?.data ?? [];
  const notifPrefs = notificationPrefsQuery?.data ?? [];

  const [fullName, setFullName] = useState(user?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [phone, setPhone] = useState(user?.phone ?? trainer?.phone ?? "");
  const [bio, setBio] = useState(trainer?.bio ?? "");
  const [specialtiesText, setSpecialtiesText] = useState((trainer?.specialties ?? []).join(", "));

  useEffect(() => {
    if (route?.params?.view) {
      setSection(normalizeTrainerSection(route.params.view));
    }
  }, [route?.params?.view]);

  useEffect(() => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
  }, [section]);

  useEffect(() => {
    if (user?.full_name) setFullName(user.full_name);
    if (user?.email) setEmail(user.email);
    if (user?.phone) setPhone(user.phone);
  }, [user]);

  useEffect(() => {
    if (trainer) {
      setBio(trainer.bio ?? "");
      setSpecialtiesText((trainer.specialties ?? []).join(", "));
      if (!user?.phone && trainer.phone) setPhone(trainer.phone);
    }
  }, [trainer, user?.phone]);

  const showBanner = (text: string, tone: "success" | "error" | "info" = "success") => {
    setBanner({ text, tone });
    setTimeout(() => setBanner(null), 4000);
  };

  const handleSaveProfile = () => {
    const cleanName = fullName.trim();
    if (!cleanName) {
      showBanner("Full name is required.", "error");
      return;
    }
    const specialties = specialtiesText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    updateProfileMutation.mutate(
      {
        full_name: cleanName,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
      },
      {
        onSuccess: () => {
          if (trainer) {
            updateTrainerProfileMutation.mutate(
              {
                phone: phone.trim() || null,
                bio: bio.trim() || null,
                specialties,
              },
              {
                onSuccess: () => showBanner("Trainer profile saved.", "success"),
                onError: (err) => showBanner(getApiErrorMessage(err), "error"),
              },
            );
          } else {
            showBanner("Account profile saved.", "success");
          }
        },
        onError: (err) => showBanner(getApiErrorMessage(err), "error"),
      },
    );
  };

  const isPrefEnabled = (category: string, channel: "push" | "email", fallback: boolean) => {
    const found = notifPrefs.find((p) => p.category === category && p.channel === channel);
    return found ? found.enabled : fallback;
  };

  const togglePref = (category: string, channel: "push" | "email", fallback: boolean) => {
    updateNotificationPrefMutation.mutate({
      category,
      channel,
      enabled: !isPrefEnabled(category, channel, fallback),
    });
  };

  const displayName = user?.full_name?.trim() || "Trainer";
  const displayInitials = initials(displayName) || "TR";
  const gymLabel = gymData?.name?.trim() || user?.gym_name?.trim() || "Assigned Gym";
  const averageRating = feedback?.average_rating ?? trainer?.average_rating ?? 0;
  const totalReviews = feedback?.total_reviews ?? trainer?.total_reviews ?? 0;

  const renderSubHeader = (title: string) => (
    <View style={s.subHeader}>
      <AdaptiveGlassSurface variant="regular" shape="capsule" interactive>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Account"
          onPress={() => setSection("hub")}
          style={s.backPill}
        >
          <Ionicons name="chevron-back" size={20} color={colors.link} />
          <Text style={[s.backLabel, { color: colors.link }]}>Account</Text>
        </Pressable>
      </AdaptiveGlassSurface>
      <Text accessibilityRole="header" style={[s.subTitle, { color: colors.textPrimary }]}>
        {title}
      </Text>
      <View style={s.headerSpacer} />
    </View>
  );

  return (
    <ScrollView
      ref={scrollViewRef}
      style={[s.screen, { backgroundColor: colors.background }]}
      contentContainerStyle={s.scrollContent}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {banner ? (
        <View
          style={[
            s.banner,
            {
              backgroundColor:
                banner.tone === "error"
                  ? ALPHA.danger12
                  : banner.tone === "info"
                    ? ALPHA.link12
                    : ALPHA.success12,
            },
          ]}
        >
          <Ionicons
            name={
              banner.tone === "error"
                ? "alert-circle"
                : banner.tone === "info"
                  ? "information-circle"
                  : "checkmark-circle"
            }
            size={18}
            color={
              banner.tone === "error"
                ? colors.danger
                : banner.tone === "info"
                  ? colors.link
                  : colors.success
            }
          />
          <Text style={[s.bannerText, { color: colors.textPrimary }]}>{banner.text}</Text>
        </View>
      ) : null}

      {section === "hub" ? (
        <View style={s.container}>
          <View style={s.topBar}>
            <Text accessibilityRole="header" style={[s.pageTitle, { color: colors.textPrimary }]}>
              Account
            </Text>
          </View>

          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline }]}>
            <View style={s.identityRow}>
              <View style={[s.avatar, { backgroundColor: colors.primary }]}>
                <Text style={s.avatarText}>{displayInitials}</Text>
              </View>
              <View style={s.flex}>
                <View style={s.nameBadgeRow}>
                  <Text style={[s.profileName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {displayName}
                  </Text>
                  <View style={[s.roleBadge, { backgroundColor: ALPHA.accent12 }]}>
                    <Text style={[s.roleBadgeText, { color: colors.primary }]}>Trainer</Text>
                  </View>
                </View>
                <Text style={[s.metaText, { color: glass.textSecondary }]} numberOfLines={1}>
                  {gymLabel}
                </Text>
                {user?.email ? (
                  <Text style={[s.metaText, { color: glass.textSecondary }]} numberOfLines={1}>
                    {user.email}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={s.pillsRow}>
              <View style={[s.pill, { backgroundColor: ALPHA.accent12 }]}>
                <Ionicons name="star" size={13} color={colors.primary} />
                <Text style={[s.pillText, { color: colors.primary }]}>
                  {totalReviews > 0
                    ? `${averageRating.toFixed(1)} · ${totalReviews} review${totalReviews === 1 ? "" : "s"}`
                    : "No reviews yet"}
                </Text>
              </View>
              {user?.is_email_verified ? (
                <View style={[s.pill, { backgroundColor: ALPHA.success12 }]}>
                  <Ionicons name="checkmark-circle" size={13} color={colors.success} />
                  <Text style={[s.pillText, { color: colors.success }]}>Email Verified</Text>
                </View>
              ) : null}
            </View>
          </View>

          <Text style={[s.groupLabel, { color: glass.textSecondary }]}>COACHING & ACCOUNT</Text>
          <View style={[s.listCard, { backgroundColor: colors.surface, borderColor: glass.hairline }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSection("my_profile")}
              style={s.row}
            >
              <View style={[s.squircle, { backgroundColor: ALPHA.link12 }]}>
                <Ionicons name="person-outline" size={20} color={colors.link} />
              </View>
              <View style={s.flex}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]}>My Profile & Bio</Text>
                <Text style={[s.rowSub, { color: glass.textSecondary }]} numberOfLines={1}>
                  Name, contact details, coaching bio & specialties
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={glass.textTertiary} />
            </Pressable>

            <View style={[s.divider, { backgroundColor: glass.hairline }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => setSection("ratings")}
              style={s.row}
            >
              <View style={[s.squircle, { backgroundColor: ALPHA.accent12 }]}>
                <Ionicons name="star-outline" size={20} color={colors.primary} />
              </View>
              <View style={s.flex}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]}>My Ratings & Reviews</Text>
                <Text style={[s.rowSub, { color: glass.textSecondary }]} numberOfLines={1}>
                  {totalReviews > 0
                    ? `${averageRating.toFixed(1)} average from ${totalReviews} client review${totalReviews === 1 ? "" : "s"}`
                    : "Verified member feedback for your coaching"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={glass.textTertiary} />
            </Pressable>

            <View style={[s.divider, { backgroundColor: glass.hairline }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => setSection("security")}
              style={s.row}
            >
              <View style={[s.squircle, { backgroundColor: ALPHA.success12 }]}>
                <Ionicons name="shield-checkmark-outline" size={20} color={colors.success} />
              </View>
              <View style={s.flex}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Security</Text>
                <Text style={[s.rowSub, { color: glass.textSecondary }]} numberOfLines={1}>
                  Password & {securityEvents.length} recorded session{securityEvents.length === 1 ? "" : "s"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={glass.textTertiary} />
            </Pressable>

            <View style={[s.divider, { backgroundColor: glass.hairline }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => setSection("notifications")}
              style={s.row}
            >
              <View style={[s.squircle, { backgroundColor: ALPHA.danger12 }]}>
                <Ionicons name="notifications-outline" size={20} color={colors.danger} />
              </View>
              <View style={s.flex}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Notifications</Text>
                <Text style={[s.rowSub, { color: glass.textSecondary }]} numberOfLines={1}>
                  Client check-ins, workouts & security alerts
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={glass.textTertiary} />
            </Pressable>

            <View style={[s.divider, { backgroundColor: glass.hairline }]} />

            <Pressable
              accessibilityRole="button"
              onPress={() => setSection("preferences")}
              style={s.row}
            >
              <View style={[s.squircle, { backgroundColor: ALPHA.black08 }]}>
                <Ionicons name="contrast-outline" size={20} color={colors.textSecondary} />
              </View>
              <View style={s.flex}>
                <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Appearance</Text>
                <Text style={[s.rowSub, { color: glass.textSecondary }]}>
                  Theme: {themeMode === "system" ? "System" : themeMode === "dark" ? "Dark" : "Light"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={glass.textTertiary} />
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log Out"
            onPress={() => requestLogoutConfirmation(logout.mutate)}
            style={[s.logoutBtn, { backgroundColor: ALPHA.danger12 }]}
          >
            <Ionicons name="log-out-outline" size={20} color={colors.danger} />
            <Text style={[s.logoutText, { color: colors.danger }]}>Log Out</Text>
          </Pressable>
        </View>
      ) : null}

      {section === "my_profile" ? (
        <View style={s.container}>
          {renderSubHeader("My Profile")}
          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 14 }]}>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: glass.textSecondary }]}>Full Name</Text>
              <TextInput
                value={fullName}
                onChangeText={setFullName}
                placeholder="Your full name"
                placeholderTextColor={glass.textTertiary}
                style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: glass.textSecondary }]}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="Email address"
                placeholderTextColor={glass.textTertiary}
                style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: glass.textSecondary }]}>Phone</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="Phone number"
                placeholderTextColor={glass.textTertiary}
                style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: glass.textSecondary }]}>Coaching Specialties (comma-separated)</Text>
              <TextInput
                value={specialtiesText}
                onChangeText={setSpecialtiesText}
                placeholder="Strength, Fat Loss, Mobility"
                placeholderTextColor={glass.textTertiary}
                style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
              />
            </View>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: glass.textSecondary }]}>Coaching Bio</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                multiline
                numberOfLines={4}
                placeholder="Describe your training philosophy and certifications"
                placeholderTextColor={glass.textTertiary}
                style={[
                  s.input,
                  s.multilineInput,
                  { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background },
                ]}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={updateProfileMutation.isPending || updateTrainerProfileMutation.isPending}
              onPress={handleSaveProfile}
              style={[s.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={s.primaryBtnText}>
                {updateProfileMutation.isPending || updateTrainerProfileMutation.isPending
                  ? "Saving..."
                  : "Save Profile"}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {section === "ratings" ? (
        <View style={s.container}>
          {renderSubHeader("My Ratings")}
          {trainerFeedbackQuery?.isLoading ? (
            <View style={s.centerBox}>
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : trainerFeedbackQuery?.error ? (
            <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline }]}>
              <Text style={{ color: colors.danger }}>{getApiErrorMessage(trainerFeedbackQuery.error)}</Text>
            </View>
          ) : (
            <>
              <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 12 }]}>
                <View style={s.ratingHero}>
                  <Text style={[s.ratingNumber, { color: colors.textPrimary }]}>
                    {averageRating.toFixed(1)}
                  </Text>
                  <View>
                    <View style={s.starsRow}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Ionicons
                          key={star}
                          name={star <= Math.round(averageRating) ? "star" : "star-outline"}
                          size={18}
                          color={colors.primary}
                        />
                      ))}
                    </View>
                    <Text style={[s.metaText, { color: glass.textSecondary }]}>
                      {totalReviews} verified client review{totalReviews === 1 ? "" : "s"}
                    </Text>
                  </View>
                </View>

                {[5, 4, 3, 2, 1].map((star) => {
                  const count = feedback?.star_distribution?.[star] ?? 0;
                  const pct = totalReviews > 0 ? Math.round((count / totalReviews) * 100) : 0;
                  return (
                    <View key={star} style={s.distRow}>
                      <Text style={[s.distLabel, { color: colors.textPrimary }]}>{star}★</Text>
                      <View style={[s.distTrack, { backgroundColor: colors.background }]}>
                        <View style={[s.distFill, { backgroundColor: colors.primary, width: `${pct}%` }]} />
                      </View>
                      <Text style={[s.distCount, { color: glass.textSecondary }]}>{count}</Text>
                    </View>
                  );
                })}
              </View>

              {(feedback?.reviews ?? []).length === 0 ? (
                <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, alignItems: "center", paddingVertical: 28 }]}>
                  <Ionicons name="star-outline" size={32} color={glass.textTertiary} />
                  <Text style={[s.rowTitle, { color: colors.textPrimary, marginTop: 8 }]}>No reviews yet</Text>
                  <Text style={[s.rowSub, { color: glass.textSecondary, textAlign: "center", marginTop: 4 }]}>
                    Client ratings and coaching feedback will appear here once submitted.
                  </Text>
                </View>
              ) : (
                (feedback?.reviews ?? []).map((review) => (
                  <View
                    key={review.id}
                    style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 8 }]}
                  >
                    <View style={s.reviewTop}>
                      <View style={s.flex}>
                        <Text style={[s.rowTitle, { color: colors.textPrimary }]}>{review.member_name}</Text>
                        <Text style={[s.rowSub, { color: glass.textSecondary }]}>
                          {formatDate(review.created_at)}
                        </Text>
                      </View>
                      <View style={s.starsRow}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Ionicons
                            key={star}
                            name={star <= review.rating ? "star" : "star-outline"}
                            size={14}
                            color={colors.primary}
                          />
                        ))}
                      </View>
                    </View>
                    {review.feedback_option ? (
                      <Text style={[s.pillText, { color: colors.primary }]}>{review.feedback_option}</Text>
                    ) : null}
                    {review.feedback_text ? (
                      <Text style={[s.bodyText, { color: colors.textPrimary }]}>{review.feedback_text}</Text>
                    ) : null}
                  </View>
                ))
              )}
            </>
          )}
        </View>
      ) : null}

      {section === "security" ? (
        <View style={s.container}>
          {renderSubHeader("Security")}
          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 12 }]}>
            <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Change Password</Text>
            <Controller
              control={control}
              name="old_password"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  secureTextEntry
                  value={value}
                  onChangeText={onChange}
                  placeholder="Current password"
                  placeholderTextColor={glass.textTertiary}
                  style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
                />
              )}
            />
            {errors.old_password?.message ? (
              <Text style={{ color: colors.danger, fontSize: 12 }}>{errors.old_password.message}</Text>
            ) : null}
            <Controller
              control={control}
              name="new_password"
              render={({ field: { value, onChange } }) => (
                <TextInput
                  secureTextEntry
                  value={value}
                  onChangeText={onChange}
                  placeholder="New password"
                  placeholderTextColor={glass.textTertiary}
                  style={[s.input, { color: colors.textPrimary, borderColor: colors.border, backgroundColor: colors.background }]}
                />
              )}
            />
            {errors.new_password?.message ? (
              <Text style={{ color: colors.danger, fontSize: 12 }}>{errors.new_password.message}</Text>
            ) : null}
            {changePassword.error ? (
              <Text style={{ color: colors.danger, fontSize: 12 }}>{getApiErrorMessage(changePassword.error)}</Text>
            ) : null}
            {changePassword.isSuccess ? (
              <Text style={{ color: colors.success, fontSize: 12 }}>Password updated successfully.</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={changePassword.isPending}
              onPress={() => {
                void submitPasswordChange();
              }}
              style={[s.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={s.primaryBtnText}>
                {changePassword.isPending ? "Updating..." : "Update Password"}
              </Text>
            </Pressable>
          </View>

          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 10 }]}>
            <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Recent Sessions</Text>
            {securityEvents.length === 0 ? (
              <Text style={[s.rowSub, { color: glass.textSecondary }]}>No recent login sessions recorded.</Text>
            ) : (
              securityEvents.map((ev) => (
                <View key={ev.id} style={s.sessionRow}>
                  <View style={s.flex}>
                    <Text style={[s.bodyText, { color: colors.textPrimary, fontWeight: "600" }]}>
                      {ev.device_name || "Device Session"}
                    </Text>
                    <Text style={[s.rowSub, { color: glass.textSecondary }]}>
                      {formatDate(ev.created_at)} {ev.ip_address ? `· ${ev.ip_address}` : ""}
                    </Text>
                  </View>
                  {ev.is_current ? (
                    <View style={[s.pill, { backgroundColor: ALPHA.success12 }]}>
                      <Text style={[s.pillText, { color: colors.success }]}>Current</Text>
                    </View>
                  ) : null}
                </View>
              ))
            )}
            <Pressable
              accessibilityRole="button"
              disabled={revokeSessionsMutation.isPending}
              onPress={() =>
                revokeSessionsMutation.mutate(undefined, {
                  onSuccess: () => showBanner("Other sessions signed out.", "success"),
                  onError: (err) => showBanner(getApiErrorMessage(err), "error"),
                })
              }
              style={[s.logoutBtn, { backgroundColor: ALPHA.danger12, marginTop: 4 }]}
            >
              <Text style={[s.logoutText, { color: colors.danger }]}>Sign Out Other Devices</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {section === "notifications" ? (
        <View style={s.container}>
          {renderSubHeader("Notifications")}
          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 14 }]}>
            {[
              { key: "attendance", label: "Client Attendance", desc: "Check-ins and session activity" },
              { key: "workouts", label: "Workouts & Coaching", desc: "Updates to assigned training plans" },
              { key: "security", label: "Account Security", desc: "Login alerts and password updates" },
            ].map((item) => (
              <View key={item.key} style={s.prefRow}>
                <View style={s.flex}>
                  <Text style={[s.rowTitle, { color: colors.textPrimary }]}>{item.label}</Text>
                  <Text style={[s.rowSub, { color: glass.textSecondary }]}>{item.desc}</Text>
                </View>
                <Switch
                  value={isPrefEnabled(item.key, "push", true)}
                  onValueChange={() => togglePref(item.key, "push", true)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                />
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {section === "preferences" ? (
        <View style={s.container}>
          {renderSubHeader("Appearance")}
          <View style={[s.card, { backgroundColor: colors.surface, borderColor: glass.hairline, gap: 10 }]}>
            <Text style={[s.rowTitle, { color: colors.textPrimary }]}>Theme</Text>
            <View style={s.themeRow}>
              {(["system", "light", "dark"] as const).map((mode) => {
                const selected = themeMode === mode;
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setThemeMode(mode)}
                    style={[
                      s.themeChip,
                      {
                        backgroundColor: selected ? colors.primary : colors.background,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text style={{ color: selected ? "#FFFFFF" : colors.textPrimary, fontWeight: "600", textTransform: "capitalize" }}>
                      {mode}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 120, maxWidth: 720, width: "100%", alignSelf: "center" },
  container: { gap: 16 },
  flex: { flex: 1, minWidth: 0 },
  topBar: { paddingVertical: 4 },
  pageTitle: { fontSize: 32, fontWeight: "700", letterSpacing: -0.6 },
  subHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  backPill: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 10, minHeight: 40 },
  backLabel: { fontSize: 15, fontWeight: "600" },
  subTitle: { fontSize: 18, fontWeight: "700" },
  headerSpacer: { width: 76 },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, borderRadius: 14, marginBottom: 12 },
  bannerText: { flex: 1, fontSize: 13, fontWeight: "600" },
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16 },
  listCard: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  identityRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  nameBadgeRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  profileName: { fontSize: 19, fontWeight: "700" },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  roleBadgeText: { fontSize: 11, fontWeight: "700" },
  metaText: { fontSize: 13, marginTop: 2 },
  pillsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  pill: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  pillText: { fontSize: 12, fontWeight: "600" },
  groupLabel: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, paddingHorizontal: 4, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 14 },
  squircle: { width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSub: { fontSize: 13, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 64 },
  logoutBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, minHeight: 50, borderRadius: 16 },
  logoutText: { fontSize: 16, fontWeight: "700" },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, fontWeight: "600" },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 44 },
  multilineInput: { minHeight: 96, textAlignVertical: "top" },
  primaryBtn: { minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", marginTop: 4 },
  primaryBtnText: { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  centerBox: { paddingVertical: 40, alignItems: "center" },
  ratingHero: { flexDirection: "row", alignItems: "center", gap: 16 },
  ratingNumber: { fontSize: 42, fontWeight: "800" },
  starsRow: { flexDirection: "row", gap: 3 },
  distRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  distLabel: { width: 26, fontSize: 12, fontWeight: "700" },
  distTrack: { flex: 1, height: 8, borderRadius: 4, overflow: "hidden" },
  distFill: { height: 8, borderRadius: 4 },
  distCount: { width: 22, textAlign: "right", fontSize: 12, fontWeight: "600" },
  reviewTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 10 },
  bodyText: { fontSize: 14, lineHeight: 20 },
  sessionRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  prefRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  themeRow: { flexDirection: "row", gap: 10 },
  themeChip: { flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
