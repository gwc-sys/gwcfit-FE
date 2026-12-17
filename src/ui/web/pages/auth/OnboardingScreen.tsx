import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { AppLogo } from "../../../../components/AppLogo";
import { Screen } from "../../components/Screen";
import { useAppTheme } from "../../../../theme/AppThemeProvider";
import type { ThemeColors } from "../../theme/theme";
import type * as React from "react";
import type { useOnboardingScreenPresentation } from "../../../../screens/auth/OnboardingScreen";

const features = [
  { icon: "pulse-outline" as const, label: "Activity", detail: "Daily insights", tone: "primary" as const, soft: "primarySoft" as const },
  { icon: "barbell-outline" as const, label: "Workouts", detail: "Training plans", tone: "link" as const, soft: "linkSoft" as const },
  { icon: "nutrition-outline" as const, label: "Nutrition", detail: "Meal tracking", tone: "success" as const, soft: "successSoft" as const },
];

export function OnboardingScreenView({ model }: { model: ReturnType<typeof useOnboardingScreenPresentation> }): React.ReactNode {
  const { colors, isDark, toggleColorScheme } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = createStyles(colors, width < 640);
  if (model == null || typeof model !== "object" || !("kind" in model)) return model;
  const { navigation, index, last, goNext, onSkip } = model.props;
  const title = index === 0 ? "Your gym, in sync." : index === 1 ? "Build your routine." : "Ready when you are.";
  const body = index === 0 ? "A simpler, focused way to manage training, members, and progress." : index === 1 ? "Set your goal and let PulseFit keep your training organized." : "Connect your fitness tools when it works for you.";

  return <Screen noPadding style={styles.screen} contentContainerStyle={styles.page}>
    <View style={styles.topBar}>
      <Pressable accessibilityRole="button" accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"} onPress={toggleColorScheme} style={styles.themeControl}>
        <Ionicons name={isDark ? "sunny-outline" : "moon-outline"} size={17} color={colors.link} /><Text style={styles.themeText}>{isDark ? "Dark" : "Light"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Skip onboarding" onPress={onSkip} style={styles.skipControl}><Text style={styles.skipText}>Skip</Text><Ionicons name="chevron-forward" size={16} color={colors.primary} /></Pressable>
    </View>
    <View style={styles.card}>
      <View style={styles.brandRow}><AppLogo size={48} chromeless /><Text style={styles.brand}>Pulse<Text style={styles.brandAccent}>Fit</Text></Text></View>
      <View style={styles.copy}><Text style={styles.eyebrow}>WELCOME</Text><Text style={styles.title}>{title}</Text><Text style={styles.body}>{body}</Text></View>
      <View style={styles.featureGrid}>{features.map((feature) => <View key={feature.label} style={styles.feature}><View style={[styles.featureIcon, { backgroundColor: colors[feature.soft] }]}><Ionicons name={feature.icon} size={18} color={colors[feature.tone]} /></View><View><Text style={styles.featureLabel}>{feature.label}</Text><Text style={styles.featureDetail}>{feature.detail}</Text></View></View>)}</View>
      <Pressable accessibilityRole="button" onPress={goNext} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}><Text style={styles.ctaText}>{last ? "Create Account" : "Get Started"}</Text><Ionicons name="arrow-forward" size={18} color={colors.textOnPrimary} /></Pressable>
      <View style={styles.pagination}>{[0, 1, 2].map((step) => <View key={step} style={[styles.dot, step === index && styles.dotActive]} />)}</View>
      <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Login")} style={styles.signIn}><Text style={styles.signInText}>Already have an account? Sign in</Text></Pressable>
    </View>
  </Screen>;
}

const createStyles = (colors: ThemeColors, compact: boolean) => StyleSheet.create({
  screen: { backgroundColor: colors.background }, page: { flex: 1, width: "100%", padding: compact ? 20 : 32, justifyContent: "space-between" }, topBar: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  themeControl: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }, themeText: { color: colors.ink, fontSize: 15, fontWeight: "600" }, skipControl: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 12 }, skipText: { color: colors.primary, fontSize: 15, fontWeight: "600" },
  card: { width: "100%", maxWidth: 560, alignSelf: "center", alignItems: "center", padding: compact ? 24 : 40, borderRadius: 24, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, gap: compact ? 24 : 32 }, brandRow: { flexDirection: "row", alignItems: "center", gap: 12 }, brand: { color: colors.ink, fontSize: 24, fontWeight: "800", letterSpacing: -0.5 }, brandAccent: { color: colors.primary },
  copy: { alignItems: "center", gap: 8, maxWidth: 400 }, eyebrow: { color: colors.primary, fontSize: 12, fontWeight: "700", letterSpacing: 1.1 }, title: { color: colors.ink, fontSize: compact ? 30 : 36, lineHeight: compact ? 36 : 42, fontWeight: "700", letterSpacing: -0.8, textAlign: "center" }, body: { color: colors.textSecondary, fontSize: 16, lineHeight: 23, textAlign: "center" },
  featureGrid: { width: "100%", flexDirection: compact ? "column" : "row", gap: 12 }, feature: { flex: 1, minHeight: 76, flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 14, backgroundColor: colors.surfaceSecondary, borderWidth: 1, borderColor: colors.border }, featureIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" }, featureLabel: { color: colors.ink, fontSize: 14, fontWeight: "700" }, featureDetail: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  cta: { width: "100%", minHeight: 52, borderRadius: 14, backgroundColor: colors.primary, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }, pressed: { opacity: 0.78 }, ctaText: { color: colors.textOnPrimary, fontSize: 16, fontWeight: "700" }, pagination: { flexDirection: "row", alignItems: "center", gap: 6 }, dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.disabledSurface }, dotActive: { width: 22, backgroundColor: colors.primary }, signIn: { minHeight: 32, justifyContent: "center" }, signInText: { color: colors.link, fontSize: 14, fontWeight: "600" },
});
