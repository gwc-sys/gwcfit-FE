import { Platform, StyleSheet } from "react-native";
import { radius, spacing, typography } from "../../../theme/theme";
import type { ThemeColors } from "../../../theme/theme";

function isDarkColors(colors: ThemeColors): boolean {
  return String(colors.background).toLowerCase() === "#000000" || String(colors.surface).toLowerCase() === "#1c1c1e";
}

function webBoxShadow(shadow: string): Record<string, unknown> {
  return Platform.OS === "web" ? { boxShadow: shadow } : {};
}

export const createStyles = (colors: ThemeColors) => {
  const isDark = isDarkColors(colors);
  const cardShadow = isDark
    ? "inset 0 0 0 1px rgba(255, 255, 255, 0.12), 0 14px 36px rgba(0, 0, 0, 0.42)"
    : "inset 0 0 0 1px rgba(15, 23, 42, 0.08), 0 10px 28px rgba(15, 23, 42, 0.06)";
  const tileShadow = isDark
    ? "inset 0 0 0 1px rgba(255, 255, 255, 0.12)"
    : "inset 0 0 0 1px rgba(15, 23, 42, 0.10)";
  const tileBg = isDark ? "rgba(255, 255, 255, 0.04)" : colors.background;

  return StyleSheet.create({
    screen: {
      gap: 20,
      paddingTop: spacing.md,
      paddingBottom: 96,
    },
    form: {
      gap: 20,
    },
    identityCard: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 18,
      ...webBoxShadow(cardShadow),
    },
    identityLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      flex: 1,
      minWidth: 240,
    },
    identityAvatar: {
      width: 52,
      height: 52,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
      ...webBoxShadow(
        isDark
          ? "inset 0 0 0 1.5px rgba(233, 30, 99, 0.45)"
          : "inset 0 0 0 1.5px rgba(233, 30, 99, 0.25)"
      ),
    },
    identityAvatarText: {
      fontSize: 18,
      lineHeight: 22,
      fontWeight: "700",
      color: colors.primary,
    },
    identityTextWrap: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    identityName: {
      fontSize: 19,
      lineHeight: 24,
      fontWeight: "700",
      color: colors.ink,
    },
    identityMetaRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    codePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    codePillText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.muted,
    },
    sectionCard: {
      gap: 18,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 24,
      ...webBoxShadow(cardShadow),
    },
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingBottom: 14,
      ...webBoxShadow(
        isDark
          ? "inset 0 -1px 0 rgba(255, 255, 255, 0.08)"
          : "inset 0 -1px 0 rgba(15, 23, 42, 0.07)"
      ),
    },
    sectionIcon: {
      width: 38,
      height: 38,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    sectionTitleWrap: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    groupTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: "700",
      color: colors.ink,
    },
    sectionSubtitle: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.muted,
    },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
    },
    col: {
      flexGrow: 1,
      flexBasis: 280,
      minWidth: 240,
    },
    fieldGroup: {
      gap: 8,
    },
    fieldLabel: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "600",
      color: colors.ink,
    },
    fieldHelper: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.muted,
    },
    fieldError: {
      ...typography.small,
      fontWeight: "500",
      color: colors.danger,
    },
    statusRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    genderRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    footerBar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 12,
      paddingTop: 18,
      ...webBoxShadow(
        isDark
          ? "inset 0 1px 0 rgba(255, 255, 255, 0.08)"
          : "inset 0 1px 0 rgba(15, 23, 42, 0.07)"
      ),
    },
    cancelButton: {
      minWidth: 120,
      minHeight: 46,
    },
    saveButton: {
      minWidth: 180,
      minHeight: 46,
    },
  });
};
