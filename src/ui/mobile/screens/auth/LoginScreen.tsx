import { useMemo, useState } from "react";
import { StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Controller } from "react-hook-form";

import { AdaptiveGlassSurface } from "../../components/AdaptiveGlassSurface";
import { Pressable } from "../../components/NativePressable";
import { NoticeBanner } from "../../components/NoticeBanner";
import { Screen } from "../../components/Screen";
import { AppLogo } from "../../../../components/AppLogo";
import {
  getMobileSemanticPalette,
  getMobileViewportMetrics,
  type MobileSemanticPalette,
} from "../../theme/theme";
import { getApiErrorMessage } from "../../../../services/api/client";
import { showAlert } from "../../../../utils/appAlert";
import type { useLoginScreenPresentation } from "../../../../screens/auth/LoginScreen";

export function LoginScreenView({ model }: { model: ReturnType<typeof useLoginScreenPresentation> }) {
  const {
    navigation,
    canGoBack,
    control,
    errors,
    passwordVisible,
    setPasswordVisible,
    colors,
    isDark,
    toggleColorScheme,
    loginMutation,
    submit,
    sessionNotice,
  } = model.props;

  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const { width, height } = useWindowDimensions();
  const rawInsets = typeof useSafeAreaInsets === "function" ? useSafeAreaInsets() : null;
  const vp = getMobileViewportMetrics(width, height, rawInsets);
  const palette = useMemo(() => getMobileSemanticPalette(Boolean(isDark)), [isDark]);
  const styles = useMemo(() => createStyles(palette), [palette]);

  const handleAppleSignIn = () => {
    showAlert(
      "Apple Sign-In",
      "Apple Sign-In is configured for registered iOS accounts. Please use your email and password to log in to this workspace."
    );
  };

  const handleFaceIdSignIn = () => {
    showAlert(
      "Face ID",
      "Biometric authentication is configured on enrolled devices. Please use your email and password to log in."
    );
  };

  const handleClose = () => {
    if (canGoBack) {
      navigation.goBack();
    } else {
      navigation.navigate("PublicLanding" as any);
    }
  };

  return (
    <Screen
      scroll
      keyboard
      noPadding
      reference={false}
      contentContainerStyle={[
        styles.page,
        {
          paddingHorizontal: vp.horizontalPadding,
          paddingBottom: Math.max(vp.safeBottomPadding, 28),
        },
      ]}
    >
      {/* ── Top Navigation Bar (Floating Liquid Glass Actions) ── */}
      <View style={styles.topNav}>
        <View style={styles.topNavActions}>
          <AdaptiveGlassSurface variant="regular" shape="circle" interactive>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle Theme"
              onPress={toggleColorScheme}
              style={({ pressed }) => [styles.themeToggleBtn, pressed && { opacity: 0.7 }]}
            >
              <Ionicons name={isDark ? "sunny-outline" : "moon-outline"} size={18} color={palette.accent} />
            </Pressable>
          </AdaptiveGlassSurface>

          <AdaptiveGlassSurface variant="regular" shape="capsule" interactive>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={handleClose}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </AdaptiveGlassSurface>
        </View>
      </View>

      {/* ── Brand Hero Section ── */}
      <View style={styles.heroSection}>
        {/* Glowing Logo Badge */}
        <AppLogo size={68} />

        {/* Tagline Pill */}
        <View style={styles.taglinePill}>
          <Text style={styles.taglinePillText}>YOUR GYM. CONNECTED.</Text>
        </View>

        {/* Main Heading */}
        <View style={styles.headingWrap}>
          <Text style={[styles.headingWhite, { fontSize: vp.heroTitleSize }]}>A clearer view.</Text>
          <Text style={[styles.headingGradient, { fontSize: vp.heroTitleSize }]}>A stronger journey.</Text>
        </View>

        {/* Body Subtext */}
        <Text style={styles.bodySubtext}>
          Manage your workout routines, meal plans, and personal coaching in one native Apple workspace.
        </Text>
      </View>

      {/* ── 3-Column Metrics Bar ── */}
      <View style={[styles.metricsBar, { gap: vp.gridGap }]}>
        <View style={[styles.metricCard, vp.isUltraCompact && { paddingHorizontal: 4 }]}>
          <Text style={[styles.metricValue, vp.isUltraCompact && { fontSize: 15 }]} numberOfLines={1}>99.9%</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>Door Uptime</Text>
        </View>

        <View style={[styles.metricCard, vp.isUltraCompact && { paddingHorizontal: 4 }]}>
          <Text style={[styles.metricValue, vp.isUltraCompact && { fontSize: 15 }]} numberOfLines={1}>1.2M+</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>Check-ins</Text>
        </View>

        <View style={[styles.metricCard, vp.isUltraCompact && { paddingHorizontal: 4 }]}>
          <Text style={[styles.metricValue, vp.isUltraCompact && { fontSize: 15 }]} numberOfLines={1}>{"< 0.2s"}</Text>
          <Text style={styles.metricLabel} numberOfLines={1}>RFID Auth</Text>
        </View>
      </View>

      {/* ── Card Container: Sign In Form ── */}
      <View style={[styles.formCard, { padding: vp.cardPadding }]}>
        {/* Form Headers */}
        <View style={styles.formHeaders}>
          <Text style={styles.formCategoryLabel}>WELCOME BACK</Text>
          <Text style={styles.formTitle}>Sign in to PulseFit</Text>
          <Text style={styles.formSubtext}>Use your registered gym email and password.</Text>
        </View>

        {/* EMAIL Field */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>EMAIL</Text>
          <Controller
            control={control}
            name="email"
            render={({ field: { onBlur, onChange, value } }) => (
              <>
                <View
                  style={[
                    styles.inputContainer,
                    emailFocused && styles.inputFocused,
                    !!errors.email && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Email, required"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder="you@example.com"
                    placeholderTextColor={palette.textTertiary}
                    style={styles.textInput}
                    value={value}
                    onChangeText={onChange}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => {
                      setEmailFocused(false);
                      onBlur();
                    }}
                  />
                  <Text style={styles.trailingIcon}>@</Text>
                </View>
                {errors.email?.message ? (
                  <Text style={styles.fieldErrorText}>{errors.email.message}</Text>
                ) : null}
              </>
            )}
          />
        </View>

        {/* PASSWORD Field */}
        <View style={styles.fieldGroup}>
          <View style={styles.passwordLabelRow}>
            <Text style={styles.fieldLabel}>PASSWORD</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Forgot password?"
              onPress={() => navigation.navigate("AccountRecovery")}
              style={({ pressed }) => [pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.forgotPasswordLink}>Forgot password?</Text>
            </Pressable>
          </View>

          <Controller
            control={control}
            name="password"
            render={({ field: { onBlur, onChange, value } }) => (
              <>
                <View
                  style={[
                    styles.inputContainer,
                    passwordFocused && styles.inputFocused,
                    !!errors.password && styles.inputError,
                  ]}
                >
                  <TextInput
                    accessibilityLabel="Password, required"
                    autoComplete="password"
                    placeholder="••••••••"
                    placeholderTextColor={palette.textTertiary}
                    secureTextEntry={!passwordVisible}
                    maxLength={72}
                    style={styles.textInput}
                    value={value}
                    onChangeText={onChange}
                    onFocus={() => setPasswordFocused(true)}
                    onBlur={() => {
                      setPasswordFocused(false);
                      onBlur();
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
                    onPress={() => setPasswordVisible((v: boolean) => !v)}
                    hitSlop={8}
                  >
                    <Text style={styles.visibilityToggleText}>
                      {passwordVisible ? "Hide" : "Show"}
                    </Text>
                  </Pressable>
                </View>
                {errors.password?.message ? (
                  <Text style={styles.fieldErrorText}>{errors.password.message}</Text>
                ) : null}
              </>
            )}
          />
        </View>

        {/* Notice Banner Error / Session Expired */}
        {loginMutation.error ? (
          <NoticeBanner message={getApiErrorMessage(loginMutation.error)} tone="error" />
        ) : sessionNotice ? (
          <NoticeBanner message={sessionNotice} tone="error" />
        ) : null}

        {/* Primary Action Button: -> Sign In */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign In"
          disabled={loginMutation.isPending}
          onPress={() => {
            void submit();
          }}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && { opacity: 0.85 },
            loginMutation.isPending && { opacity: 0.65 },
          ]}
        >
          <Ionicons name="log-in-outline" size={18} color="#FFFFFF" />
          <Text style={styles.primaryButtonText}>
            {loginMutation.isPending ? "Signing in..." : "Sign In"}
          </Text>
        </Pressable>

        {/* Apple Sign-In */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in with Apple"
          onPress={handleAppleSignIn}
          style={({ pressed }) => [styles.appleButton, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="logo-apple" size={18} color={palette.isDark ? "#000000" : "#FFFFFF"} />
          <Text style={styles.appleButtonText}>Sign in with Apple</Text>
        </Pressable>

        {/* Face ID Sign-In */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign in with Face ID"
          onPress={handleFaceIdSignIn}
          style={({ pressed }) => [styles.faceIdButton, pressed && { opacity: 0.85 }]}
        >
          <Ionicons name="scan-outline" size={18} color="#34C759" />
          <Text style={styles.faceIdButtonText}>Sign in with Face ID</Text>
        </Pressable>

        {/* Footer Navigation Link */}
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate("SignUp")}
          style={({ pressed }) => [styles.createAccountWrap, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.createAccountText}>
            New to PulseFit? <Text style={styles.createAccountLink}>Create account →</Text>
          </Text>
        </Pressable>
      </View>

      {/* ── Footer Security Text ── */}
      <Text style={styles.securityFooterText}>
        © 2026 PulseFit Inc. All rights reserved. Encrypted with 256-bit AES.
      </Text>
    </Screen>
  );
}

const createStyles = (p: MobileSemanticPalette) =>
  StyleSheet.create({
  page: {
    flexGrow: 1,
    maxWidth: 480,
    alignSelf: "center",
    width: "100%",
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 32,
    backgroundColor: p.background,
  },
  topNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginBottom: 20,
  },
  topNavActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  themeToggleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: "600",
    color: p.textPrimary,
  },
  heroSection: {
    alignItems: "center",
    marginBottom: 20,
  },
  taglinePill: {
    backgroundColor: p.accentSoft,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: p.accentBorder,
    marginTop: 14,
  },
  taglinePillText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: p.accent,
    letterSpacing: 0.8,
  },
  headingWrap: {
    alignItems: "center",
    marginTop: 14,
  },
  headingWhite: {
    fontSize: 32,
    fontWeight: "700",
    color: p.textPrimary,
    letterSpacing: -0.7,
    textAlign: "center",
  },
  headingGradient: {
    fontSize: 32,
    fontWeight: "700",
    color: p.accent,
    letterSpacing: -0.7,
    textAlign: "center",
    marginTop: 2,
  },
  bodySubtext: {
    fontSize: 14,
    lineHeight: 20,
    color: p.textSecondary,
    textAlign: "center",
    maxWidth: 320,
    marginTop: 8,
  },
  metricsBar: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 20,
  },
  metricCard: {
    flex: 1,
    backgroundColor: p.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 2,
  },
  metricValue: {
    fontSize: 17,
    fontWeight: "700",
    color: p.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: p.textSecondary,
  },
  formCard: {
    backgroundColor: p.surface,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    padding: 20,
    gap: 16,
  },
  formHeaders: {
    gap: 3,
  },
  formCategoryLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: p.textSecondary,
    letterSpacing: 0.7,
  },
  formTitle: {
    fontSize: 22,
    fontWeight: "700",
    color: p.textPrimary,
    letterSpacing: -0.35,
    marginTop: 2,
  },
  formSubtext: {
    fontSize: 13.5,
    color: p.textSecondary,
    marginTop: 2,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: p.textSecondary,
    letterSpacing: 0.5,
  },
  passwordLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  forgotPasswordLink: {
    fontSize: 13,
    fontWeight: "600",
    color: p.accent,
  },
  inputContainer: {
    backgroundColor: p.surfaceInset,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: p.border,
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  inputFocused: {
    borderColor: p.accent,
  },
  inputError: {
    borderColor: p.error,
  },
  textInput: {
    flex: 1,
    color: p.textPrimary,
    fontSize: 16,
  },
  trailingIcon: {
    color: p.textTertiary,
    fontSize: 15,
    fontWeight: "600",
  },
  visibilityToggleText: {
    color: p.accent,
    fontSize: 13,
    fontWeight: "600",
  },
  fieldErrorText: {
    color: p.error,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 2,
  },
  primaryButton: {
    backgroundColor: p.accent,
    minHeight: 50,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: p.white,
  },
  appleButton: {
    backgroundColor: p.isDark ? "#FFFFFF" : "#000000",
    minHeight: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  appleButtonText: {
    fontSize: 15,
    fontWeight: "700",
    color: p.isDark ? "#000000" : "#FFFFFF",
  },
  faceIdButton: {
    backgroundColor: p.surfaceInset,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    minHeight: 48,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  faceIdButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: p.textPrimary,
  },
  createAccountWrap: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
    minHeight: 44,
  },
  createAccountText: {
    fontSize: 14,
    color: p.textSecondary,
  },
  createAccountLink: {
    color: p.accent,
    fontWeight: "700",
  },
  securityFooterText: {
    fontSize: 11.5,
    color: p.textTertiary,
    textAlign: "center",
    marginTop: 24,
    marginBottom: 12,
  },
  });
