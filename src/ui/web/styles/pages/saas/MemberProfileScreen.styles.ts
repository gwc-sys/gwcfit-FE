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
    ? "inset 0 0 0 1px rgba(255, 255, 255, 0.10)"
    : "inset 0 0 0 1px rgba(15, 23, 42, 0.08)";
  const tileBg = isDark ? "rgba(255, 255, 255, 0.04)" : colors.background;

  return StyleSheet.create({
    screen: {
      gap: 20,
      paddingTop: spacing.md,
      paddingBottom: 96,
    },
    hero: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 18,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 22,
      backgroundColor: colors.surface,
      ...webBoxShadow(cardShadow),
    },
    heroIdentity: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      flexGrow: 1,
      flexBasis: 320,
      minWidth: 260,
    },
    avatar: {
      width: 68,
      height: 68,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
      ...webBoxShadow(
        isDark
          ? "inset 0 0 0 1.5px rgba(233, 30, 99, 0.45)"
          : "inset 0 0 0 1.5px rgba(233, 30, 99, 0.28)"
      ),
    },
    avatarText: {
      fontSize: 22,
      lineHeight: 26,
      fontWeight: "700",
      color: colors.primary,
    },
    heroBody: {
      flex: 1,
      minWidth: 0,
      gap: 6,
    },
    name: {
      fontSize: 26,
      lineHeight: 32,
      fontWeight: "700",
      letterSpacing: -0.4,
      color: colors.ink,
    },
    badges: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    codePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    codePillText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.muted,
      fontVariant: ["tabular-nums"],
    },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
    },
    actionButton: {
      minHeight: 42,
      paddingHorizontal: 16,
    },
    kpiGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    kpiTile: {
      flexGrow: 1,
      flexBasis: 200,
      minWidth: 175,
      borderRadius: 14,
      padding: 16,
      gap: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      ...webBoxShadow(cardShadow),
    },
    kpiTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    kpiLabel: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600",
      letterSpacing: 0.4,
      textTransform: "uppercase",
      color: colors.muted,
    },
    kpiIconWrap: {
      width: 30,
      height: 30,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    kpiValue: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: "700",
      color: colors.ink,
    },
    kpiSub: {
      fontSize: 12.5,
      lineHeight: 17,
      color: colors.muted,
    },
    bentoGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "flex-start",
      gap: 20,
    },
    leftCol: {
      flexGrow: 1,
      flexBasis: 340,
      minWidth: 290,
      gap: 16,
    },
    rightCol: {
      flexGrow: 1.45,
      flexBasis: 480,
      minWidth: 320,
      gap: 16,
    },
    card: {
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 20,
      gap: 16,
      ...webBoxShadow(cardShadow),
    },
    cardHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    cardHeaderLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      flex: 1,
      minWidth: 0,
    },
    cardHeaderIcon: {
      width: 38,
      height: 38,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    cardKicker: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colors.muted,
    },
    cardTitle: {
      fontSize: 18,
      lineHeight: 23,
      fontWeight: "700",
      color: colors.ink,
    },
    inlineLinkButton: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    inlineLinkText: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.primary,
    },
    infoGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    infoCell: {
      flexGrow: 1,
      flexBasis: 190,
      minWidth: 170,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 5,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    infoCellLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    infoCellLabel: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.muted,
    },
    infoCellValue: {
      fontSize: 14.5,
      lineHeight: 20,
      fontWeight: "600",
      color: colors.ink,
    },
    infoCellMuted: {
      fontSize: 14,
      lineHeight: 20,
      fontWeight: "500",
      color: colors.placeholder,
    },
    progressBox: {
      gap: 8,
      borderRadius: 12,
      padding: 14,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    progressTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    progressLabel: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: "600",
      color: colors.muted,
    },
    progressValue: {
      fontSize: 12.5,
      lineHeight: 16,
      fontWeight: "700",
      color: colors.ink,
    },
    progressTrack: {
      height: 8,
      borderRadius: radius.pill,
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.12)" : "rgba(0, 0, 0, 0.08)",
      overflow: "hidden",
    },
    progressFill: {
      height: "100%",
      borderRadius: radius.pill,
    },
    planSubCard: {
      gap: 12,
      padding: 16,
      borderRadius: 14,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    planSubHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 8,
    },
    planSubTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    planSubTitle: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: "700",
      color: colors.ink,
    },
    weekGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 2,
    },
    dayChip: {
      flexGrow: 1,
      flexBasis: 132,
      minWidth: 118,
      paddingHorizontal: 11,
      paddingVertical: 9,
      borderRadius: 10,
      gap: 3,
    },
    detailList: {
      gap: 10,
    },
    detail: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      borderRadius: 11,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.04)" : colors.surface,
      ...webBoxShadow(tileShadow),
    },
    detailLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flexShrink: 0,
    },
    detailLabel: {
      fontSize: 13,
      lineHeight: 18,
      fontWeight: "500",
      color: colors.muted,
    },
    detailValue: {
      fontSize: 14.5,
      lineHeight: 20,
      fontWeight: "600",
      color: colors.ink,
      flex: 1,
      textAlign: "right",
    },
    modalBackdrop: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: spacing.lg,
      backgroundColor: "rgba(0, 0, 0, 0.72)",
    },
    modalCard: {
      width: "100%",
      maxWidth: 560,
      maxHeight: "82%",
      gap: spacing.md,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 22,
      backgroundColor: colors.surface,
      ...webBoxShadow(
        isDark
          ? "inset 0 0 0 1px rgba(255, 255, 255, 0.14), 0 28px 70px rgba(0, 0, 0, 0.72)"
          : "inset 0 0 0 1px rgba(0, 0, 0, 0.08), 0 24px 60px rgba(15, 23, 42, 0.2)"
      ),
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      gap: spacing.md,
    },
    modalTitle: {
      ...typography.h2,
      color: colors.ink,
    },
    modalSubtitle: {
      ...typography.small,
      color: colors.muted,
      marginTop: 2,
    },
    closeButton: {
      width: 38,
      height: 38,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    trainerList: { flexGrow: 0 },
    trainerListContent: { gap: 10 },
    trainerOption: {
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.md,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      padding: 14,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    trainerOptionSelected: {
      borderColor: colors.primary,
      backgroundColor: colors.primarySoft,
      ...webBoxShadow("inset 0 0 0 1.5px #E91E63"),
    },
    trainerAvatar: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    trainerAvatarText: {
      ...typography.body,
      color: colors.primary,
      fontWeight: "700",
    },
    trainerInfo: { flex: 1, gap: 3 },
    trainerName: {
      fontSize: 15,
      lineHeight: 20,
      color: colors.ink,
      fontWeight: "700",
    },
    trainerMastery: {
      ...typography.small,
      color: colors.muted,
    },
    modalActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 10,
      paddingTop: 6,
    },
    errorText: {
      ...typography.small,
      color: colors.danger,
    },
    emptyText: {
      ...typography.body,
      color: colors.muted,
      textAlign: "center",
      padding: spacing.lg,
    },
  });
};
