import { StyleSheet } from "react-native";
import { lightThemeColors, radii, spacing, type, type ThemeColors } from "../../theme/theme";

export const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.background,
    },
    hero: {
      height: 360,
      backgroundColor: "#1C1C1E",
    },
    heroOverlay: {
      flex: 1,
      paddingHorizontal: 24,
      paddingTop: 28,
      justifyContent: "space-between",
    },
    heroCopy: {
      paddingBottom: 36,
      gap: spacing.sm,
    },
    kicker: {
      color: colors.primary,
      fontSize: type.body,
      fontWeight: "900",
    },
    title: {
      color: "#FFFFFF",
      fontSize: 40,
      fontWeight: "900",
    },
    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    meta: {
      color: "#FFFFFF",
      fontSize: type.body,
      fontWeight: "800",
      marginRight: 8,
    },
    sheet: {
      flex: 1,
      marginTop: -22,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      backgroundColor: colors.surface,
      padding: spacing.lg,
      gap: spacing.lg,
    },
    timerCard: {
      borderRadius: radii.lg,
      backgroundColor: isDark ? colors.surfaceElevated : colors.surfaceMuted,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
      alignItems: "center",
      gap: spacing.sm,
    },
    timerLabel: {
      color: colors.textSecondary,
      fontWeight: "900",
    },
    timer: {
      color: colors.ink,
      fontSize: 52,
      fontWeight: "900",
    },
    controls: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
    },
    iconButton: {
      width: 56,
      height: 56,
      borderRadius: radii.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    playButton: {
      width: 72,
      height: 72,
      borderRadius: radii.pill,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
    },
    sectionTitle: {
      color: colors.ink,
      fontSize: type.h2,
      fontWeight: "900",
    },
    description: {
      color: colors.textSecondary,
      fontSize: type.body,
      lineHeight: 25,
    },
    steps: {
      gap: spacing.md,
    },
    step: {
      flexDirection: "row",
      gap: spacing.md,
    },
    stepIcon: {
      width: 32,
      height: 32,
      borderRadius: radii.pill,
      backgroundColor: colors.primary,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 4,
    },
    stepCopy: {
      flex: 1,
    },
    stepTitle: {
      color: colors.ink,
      fontSize: type.body,
      fontWeight: "900",
      marginBottom: 4,
    },
    stepText: {
      color: colors.textSecondary,
      fontSize: type.body,
      lineHeight: 24,
    },
  });

export const styles = createStyles(lightThemeColors, false);
