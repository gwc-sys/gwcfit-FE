import { Platform, StyleSheet } from "react-native";
import { radius, spacing } from "../../../theme/theme";
import type { ThemeColors } from "../../../theme/theme";

function isDarkColors(colors: ThemeColors): boolean {
  return String(colors.background).toLowerCase() === "#000000" || String(colors.surface).toLowerCase() === "#1c1c1e";
}

function webBoxShadow(shadow: string): Record<string, unknown> {
  return Platform.OS === "web" ? { boxShadow: shadow } : {};
}

export const createStyles = (colors: ThemeColors) => {
  const isDark = isDarkColors(colors);
  const hairline = isDark ? "rgba(255, 255, 255, 0.11)" : "rgba(15, 23, 42, 0.08)";
  const hairlineStrong = isDark ? "rgba(255, 255, 255, 0.16)" : "rgba(15, 23, 42, 0.13)";
  const cardShadow = isDark
    ? "inset 0 0 0 1px rgba(255, 255, 255, 0.11), 0 14px 36px rgba(0, 0, 0, 0.42)"
    : "inset 0 0 0 1px rgba(15, 23, 42, 0.08), 0 10px 28px rgba(15, 23, 42, 0.06)";
  const tileShadow = `inset 0 0 0 1px ${hairline}`;
  const tileBg = isDark ? "rgba(255, 255, 255, 0.04)" : colors.background;
  const subtleSurface = isDark ? "rgba(255, 255, 255, 0.035)" : "rgba(15, 23, 42, 0.025)";

  return StyleSheet.create({
    screen: {
      gap: 18,
      paddingTop: 16,
      paddingBottom: 112,
    },
    screenCompact: {
      gap: 14,
    },
    pageHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 16,
      marginBottom: 2,
    },
    pageHeaderCompact: {
      flexDirection: "column",
    },
    pageTitle: {
      fontSize: 30,
      fontWeight: "800",
      color: colors.textPrimary,
      letterSpacing: -0.5,
    },
    pageSubtitle: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 4,
      fontWeight: "400",
    },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    headerButton: {
      height: 40,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      borderWidth: 1,
      borderColor: colors.separator,
      borderRadius: 9999,
      paddingHorizontal: 16,
      backgroundColor: isDark ? tileBg : colors.surface,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    headerButtonText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    addButton: {
      height: 40,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderRadius: 9999,
      paddingHorizontal: 20,
      backgroundColor: colors.primary,
      ...webBoxShadow("0 6px 18px rgba(233, 30, 99, 0.34)"),
    },
    addButtonText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.textOnPrimary,
    },

    /* Sub-page Header & Full-Page Views */
    subpageHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 16,
      marginBottom: 2,
    },
    subpageHeaderLeft: {
      flex: 1,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
    },
    backButton: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    subpageTitleBlock: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    subpageTitle: {
      fontSize: 24,
      lineHeight: 30,
      fontWeight: "800",
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    subpageSubtitle: {
      fontSize: 13,
      lineHeight: 18,
      color: colors.textSecondary,
      fontVariant: ["tabular-nums"],
    },
    subpageEditButton: {
      width: 40,
      height: 40,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(233, 30, 99, 0.32)"),
    },
    pageHeroCard: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 18,
      borderRadius: 18,
      padding: 22,
      backgroundColor: colors.surface,
      ...webBoxShadow(cardShadow),
    },
    pageHeroIdentity: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      flexGrow: 1,
      flexBasis: 320,
      minWidth: 260,
    },
    pageHeroActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 10,
    },
    pageSectionCard: {
      borderRadius: 18,
      padding: 22,
      backgroundColor: colors.surface,
      gap: 16,
      ...webBoxShadow(cardShadow),
    },
    pageFooterBar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: 12,
      paddingTop: 4,
    },

    /* 4 Stat Cards Row */
    metrics: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
      width: "100%",
    },
    countCard: {
      flex: 1,
      minWidth: 180,
      minHeight: 120,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 18,
      justifyContent: "space-between",
      ...webBoxShadow(cardShadow),
    },
    countIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    countValue: {
      fontSize: 30,
      fontWeight: "800",
      color: colors.textPrimary,
      marginTop: 12,
      marginBottom: 2,
      fontVariant: ["tabular-nums"],
    },
    countLabel: {
      fontSize: 13,
      fontWeight: "500",
      color: colors.textSecondary,
    },

    /* Filter Row Tabs */
    filterRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      marginTop: 4,
      marginBottom: 2,
    },
    filterPill: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 9999,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: subtleSurface,
      ...webBoxShadow(tileShadow),
    },
    filterPillSelected: {
      backgroundColor: colors.primary,
      ...webBoxShadow("0 4px 14px rgba(233, 30, 99, 0.28)"),
    },
    filterText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    filterTextSelected: {
      color: colors.textOnPrimary,
      fontWeight: "700",
    },
    filterCountBadge: {
      paddingHorizontal: 7,
      paddingVertical: 1,
      borderRadius: 999,
      backgroundColor: "rgba(255, 255, 255, 0.22)",
    },
    filterCountText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.white,
    },

    /* Full Width Search Bar */
    searchWrap: {
      height: 46,
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.separator,
      paddingHorizontal: 16,
      backgroundColor: isDark ? tileBg : colors.surface,
      marginVertical: 4,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    searchInput: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as Record<string, unknown>) : {}),
    },

    /* Table Container Card */
    tableCard: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      overflow: "hidden",
      backgroundColor: colors.surface,
      marginTop: 4,
      ...webBoxShadow(cardShadow),
    },
    tableHeader: {
      minHeight: 46,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 24,
      backgroundColor: subtleSurface,
      ...webBoxShadow(`inset 0 -1px 0 0 ${hairline}`),
    },
    columnHeader: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.textSecondary,
      letterSpacing: 0.6,
      textTransform: "uppercase",
    },
    userColumn: {
      flex: 2.5,
    },
    roleColumn: {
      flex: 1.5,
    },
    gymColumn: {
      flex: 1.6,
    },
    statusColumn: {
      flex: 1.2,
    },
    joinColumn: {
      flex: 1.5,
    },
    actionColumn: {
      flex: 1.2,
      textAlign: "right",
    },

    /* Row Item */
    userRow: {
      minHeight: 74,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 24,
      paddingVertical: 14,
      backgroundColor: colors.surface,
    },
    userRowCompact: {
      flexDirection: "column",
      alignItems: "stretch",
    },
    separator: {
      height: 1,
      backgroundColor: hairline,
    },
    userCell: {
      flex: 2.5,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    avatar: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.success,
    },
    avatarReception: {
      backgroundColor: colors.link,
    },
    avatarTrainer: {
      backgroundColor: colors.primary,
    },
    avatarDefault: {
      backgroundColor: colors.link,
    },
    avatarText: {
      color: colors.textOnPrimary,
      fontWeight: "800",
      fontSize: 14,
    },
    avatarReceptionText: {
      color: colors.textOnPrimary,
      fontWeight: "800",
      fontSize: 14,
    },
    userBody: {
      flex: 1,
      minWidth: 0,
    },
    userName: {
      fontSize: 14.5,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    userMeta: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    userPhone: {
      fontSize: 11.5,
      color: colors.textSecondary,
      marginTop: 1,
    },
    roleCell: {
      flex: 1.5,
      minWidth: 0,
    },
    roleBadge: {
      alignSelf: "flex-start",
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 9999,
      borderWidth: 1,
    },
    roleBadgeReception: {
      backgroundColor: colors.linkSoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(0, 122, 255, 0.32)"),
    },
    roleTextReception: {
      color: colors.link,
      fontSize: 12,
      fontWeight: "600",
    },
    roleBadgeTrainer: {
      backgroundColor: colors.primarySoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(233, 30, 99, 0.32)"),
    },
    roleTextTrainer: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: "600",
    },
    roleBadgeGymOwner: {
      backgroundColor: colors.linkSoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(0, 122, 255, 0.32)"),
    },
    roleTextGymOwner: {
      color: colors.link,
      fontSize: 12,
      fontWeight: "600",
    },
    roleBadgeDefault: {
      backgroundColor: colors.linkSoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(0, 122, 255, 0.32)"),
    },
    roleTextDefault: {
      color: colors.link,
      fontSize: 12,
      fontWeight: "600",
    },
    gymCell: {
      flex: 1.6,
      minWidth: 0,
    },
    cellText: {
      fontSize: 13.5,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    gymSubtitle: {
      fontSize: 11.5,
      color: colors.textSecondary,
      marginTop: 2,
    },
    statusCell: {
      flex: 1.2,
      minWidth: 0,
    },
    statusBadgeActive: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 9999,
      backgroundColor: colors.successSoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(52, 199, 89, 0.35)"),
    },
    statusTextActive: {
      color: colors.success,
      fontSize: 12,
      fontWeight: "600",
    },
    statusBadgeInactive: {
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 9999,
      backgroundColor: colors.dangerSoft,
      ...webBoxShadow("inset 0 0 0 1px rgba(255, 59, 48, 0.35)"),
    },
    statusTextInactive: {
      color: colors.danger,
      fontSize: 12,
      fontWeight: "600",
    },
    statusDotActive: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.success,
    },
    statusDotInactive: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.danger,
    },
    joinCell: {
      flex: 1.5,
      minWidth: 0,
    },
    joinText: {
      fontSize: 13,
      fontWeight: "500",
      color: colors.textPrimary,
      fontVariant: ["tabular-nums"],
    },
    rowActions: {
      flex: 1.2,
      flexDirection: "row",
      justifyContent: "flex-end",
      alignItems: "center",
      gap: 8,
    },
    rowActionsCompact: {
      flexDirection: "row",
      justifyContent: "flex-end",
    },
    actionCircleButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: isDark ? tileBg : colors.background,
      alignItems: "center",
      justifyContent: "center",
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    iconButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      backgroundColor: isDark ? tileBg : colors.background,
      alignItems: "center",
      justifyContent: "center",
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    disabledIcon: {
      opacity: 0.35,
    },
    pressed: {
      opacity: 0.78,
    },

    /* Profile & Form Identity Tokens */
    modalAvatar: {
      width: 68,
      height: 68,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    modalAvatarTrainer: {
      backgroundColor: colors.primarySoft,
      ...webBoxShadow("inset 0 0 0 1.5px rgba(233, 30, 99, 0.45)"),
    },
    modalAvatarReception: {
      backgroundColor: colors.linkSoft,
      ...webBoxShadow("inset 0 0 0 1.5px rgba(0, 122, 255, 0.42)"),
    },
    modalAvatarText: {
      fontSize: 22,
      fontWeight: "800",
      color: colors.textPrimary,
    },
    modalTitleBlock: {
      flex: 1,
      minWidth: 0,
      gap: 5,
    },
    modalKicker: {
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.9,
      textTransform: "uppercase",
      color: colors.primary,
    },
    modalTitle: {
      fontSize: 25,
      lineHeight: 31,
      fontWeight: "800",
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    modalSubtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: colors.textSecondary,
    },
    badgeStrip: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
      marginTop: 2,
    },
    codePill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 9999,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    codePillText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.textSecondary,
      fontVariant: ["tabular-nums"],
    },

    /* Staff Profile Bento Summary */
    profileSectionHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    profileSectionTitle: {
      fontSize: 16,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    profileSectionSubtitle: {
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    profileKpiGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    profileKpiCard: {
      flexGrow: 1,
      flexBasis: 210,
      minWidth: 180,
      borderRadius: 16,
      padding: 18,
      backgroundColor: colors.surface,
      gap: 5,
      ...webBoxShadow(cardShadow),
    },
    profileKpiLabel: {
      fontSize: 11,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.6,
      color: colors.textSecondary,
    },
    profileKpiValue: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.textPrimary,
      marginTop: 2,
    },
    profileKpiHint: {
      fontSize: 12.5,
      color: colors.textSecondary,
    },
    profileInfoGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    profileInfoTile: {
      flexGrow: 1,
      flexBasis: 300,
      minWidth: 240,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      borderRadius: 12,
      padding: 14,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    profileInfoTileInteractive: {
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    profileInfoIconBox: {
      width: 38,
      height: 38,
      borderRadius: 10,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.primarySoft,
    },
    profileInfoBody: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    profileInfoLabel: {
      fontSize: 11.5,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    profileInfoValue: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.textPrimary,
    },
    profileInfoLink: {
      color: colors.link,
    },
    profileInfoMuted: {
      color: colors.textSecondary,
      fontWeight: "500",
    },

    /* Action Buttons */
    footerBtnCompact: {
      minHeight: 42,
      minWidth: 124,
      paddingHorizontal: 18,
    },
    footerBtnPrimary: {
      minHeight: 42,
      minWidth: 172,
      paddingHorizontal: 22,
    },

    /* Create / Edit Staff Form */
    formSectionTitle: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.textPrimary,
      letterSpacing: 0.1,
    },
    formRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
    },
    formCol: {
      flexGrow: 1,
      flexBasis: 280,
      minWidth: 240,
    },
    formGrid: {
      gap: 16,
    },
    fieldGroup: {
      gap: 8,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    roleOptionGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    roleOptionCard: {
      flexGrow: 1,
      flexBasis: 190,
      minWidth: 165,
      borderRadius: 12,
      padding: 14,
      gap: 6,
      backgroundColor: tileBg,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    roleOptionCardSelected: {
      backgroundColor: colors.primary,
      ...webBoxShadow("0 6px 18px rgba(233, 30, 99, 0.28)"),
    },
    roleOptionTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    roleOptionTitleWrap: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    roleOptionTitle: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    roleOptionTitleSelected: {
      color: colors.textOnPrimary,
    },
    roleOptionDesc: {
      fontSize: 12,
      lineHeight: 16,
      color: colors.textSecondary,
    },
    roleOptionDescSelected: {
      color: "rgba(255, 255, 255, 0.88)",
    },
    statusOptionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
    },
    statusPillOption: {
      flexGrow: 1,
      flexBasis: 220,
      minWidth: 180,
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: tileBg,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    statusPillOptionActiveSelected: {
      backgroundColor: colors.successSoft,
      ...webBoxShadow("inset 0 0 0 1.5px rgba(52, 199, 89, 0.65)"),
    },
    statusPillOptionInactiveSelected: {
      backgroundColor: colors.dangerSoft,
      ...webBoxShadow("inset 0 0 0 1.5px rgba(255, 59, 48, 0.65)"),
    },
    statusOptionBody: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    statusOptionTitle: {
      fontSize: 13.5,
      fontWeight: "700",
      color: colors.textPrimary,
    },
    statusOptionHint: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    optionGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    optionButton: {
      minHeight: 44,
      minWidth: 130,
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      borderRadius: 10,
      backgroundColor: colors.surface,
      paddingHorizontal: 12,
      ...webBoxShadow(`inset 0 0 0 1px ${hairlineStrong}`),
    },
    optionButtonSelected: {
      backgroundColor: colors.primary,
      ...webBoxShadow("0 4px 12px rgba(233, 30, 99, 0.25)"),
    },
    optionText: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.textSecondary,
    },
    optionTextSelected: {
      color: colors.textOnPrimary,
      fontWeight: "700",
    },
    readOnlyRole: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      borderRadius: 10,
      paddingHorizontal: 12,
      backgroundColor: colors.surface,
      ...webBoxShadow(tileShadow),
    },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: 12,
      marginTop: 4,
    },
    actionButton: {
      minWidth: 140,
    },
    detailGrid: {
      gap: 10,
    },
    detailRow: {
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
      borderRadius: 10,
      backgroundColor: tileBg,
      paddingHorizontal: 16,
      ...webBoxShadow(tileShadow),
    },
    detailLabel: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    detailValue: {
      fontSize: 13.5,
      color: colors.textPrimary,
      fontWeight: "600",
      flex: 1,
      minWidth: 160,
      textAlign: "right",
    },
    notice: {
      fontSize: 13,
      color: colors.primary,
      fontWeight: "600",
    },
    protectedNotice: {
      fontSize: 13,
      color: colors.textSecondary,
      borderRadius: 10,
      padding: 12,
      backgroundColor: tileBg,
      ...webBoxShadow(tileShadow),
    },
    error: {
      fontSize: 12.5,
      color: colors.danger,
      fontWeight: "600",
    },
  });
};
