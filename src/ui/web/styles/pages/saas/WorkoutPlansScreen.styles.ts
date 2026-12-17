import { StyleSheet } from "react-native";
import type { ThemeColors } from "../../../theme/theme";

export const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      gap: 20,
      paddingTop: 16,
      paddingBottom: 112,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 16,
    },
    title: {
      color: colors.ink,
      fontSize: 30,
      fontWeight: "800",
      letterSpacing: -0.5,
    },
    subtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 4,
    },
    createButton: {
      height: 42,
      paddingHorizontal: 20,
      borderRadius: 9999,
      backgroundColor: "#E91E63",
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      shadowColor: "#E91E63",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.45,
      shadowRadius: 14,
    },
    createButtonText: {
      color: colors.white,
      fontSize: 13.5,
      fontWeight: "700",
    },

    /* 3 KPI Cards Row */
    stats: {
      flexDirection: "row",
      gap: 14,
      width: "100%",
    },
    stat: {
      flex: 1,
      minWidth: 170,
      minHeight: 124,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      padding: 18,
      justifyContent: "space-between",
    },
    statTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    statIcon: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
    },
    statPill: {
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 9999,
      borderWidth: 1,
    },
    statPillText: {
      fontSize: 11,
      fontWeight: "700",
    },
    statLabel: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: "500",
    },
    statValue: {
      color: colors.ink,
      fontSize: 28,
      fontWeight: "800",
      lineHeight: 34,
      marginTop: 2,
    },
    statDetail: {
      display: "none",
    },
    manageHeader: {
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    kicker: {
      color: colors.textSecondary,
      fontSize: 11,
      fontWeight: "700",
      letterSpacing: 0.6,
      textTransform: "uppercase",
    },
    manageTitle: {
      color: colors.ink,
      fontSize: 20,
      fontWeight: "800",
      marginTop: 2,
    },

    /* Segmented Tabs */
    tabRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    tabPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 14,
      paddingVertical: 9,
      borderRadius: 9999,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabPillActive: {
      backgroundColor: "#E91E63",
      borderColor: "#E91E63",
    },
    tabPillText: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "700",
    },
    tabPillTextActive: {
      color: colors.white,
    },

    /* Panel Container */
    panelCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 20,
      gap: 16,
    },
    panelHeader: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 12,
    },
    panelTitle: {
      color: colors.ink,
      fontSize: 19,
      fontWeight: "800",
      letterSpacing: -0.3,
    },
    panelSubtitle: {
      color: colors.textSecondary,
      fontSize: 13,
      marginTop: 3,
      lineHeight: 18,
    },

    /* Member Picker */
    fieldLabel: {
      color: colors.textSecondary,
      fontSize: 11.5,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    chipWrap: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    selectChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    selectChipActive: {
      borderColor: "#E91E63",
      backgroundColor: "rgba(233, 30, 99, 0.14)",
    },
    selectChipText: {
      color: colors.ink,
      fontSize: 12.5,
      fontWeight: "600",
    },
    selectChipTextActive: {
      color: "#E91E63",
      fontWeight: "700",
    },

    /* Mon-Sun Schedule Grid */
    weekGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    dayCard: {
      flex: 1,
      minWidth: 130,
      backgroundColor: colors.background,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 6,
    },
    dayCardSelected: {
      borderColor: "#E91E63",
      borderWidth: 1.5,
    },
    dayCardAssigned: {
      borderColor: "rgba(52, 199, 89, 0.45)",
      backgroundColor: "rgba(52, 199, 89, 0.08)",
    },
    dayCardDefault: {
      borderColor: "rgba(0, 122, 255, 0.35)",
      backgroundColor: "rgba(0, 122, 255, 0.07)",
    },
    dayCardTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 6,
    },
    dayShort: {
      color: colors.ink,
      fontSize: 12.5,
      fontWeight: "800",
    },
    sourceBadge: {
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 999,
    },
    sourceBadgeAssigned: {
      backgroundColor: "rgba(52, 199, 89, 0.16)",
    },
    sourceBadgeDefault: {
      backgroundColor: "rgba(0, 122, 255, 0.16)",
    },
    sourceBadgeRest: {
      backgroundColor: "rgba(255, 255, 255, 0.08)",
    },
    sourceBadgeText: {
      fontSize: 10,
      fontWeight: "800",
    },
    dayWorkoutTitle: {
      color: colors.ink,
      fontSize: 13,
      fontWeight: "700",
    },
    dayWorkoutMeta: {
      color: colors.textSecondary,
      fontSize: 11.5,
    },
    revertBtn: {
      marginTop: 2,
      alignSelf: "flex-start",
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor: "rgba(255, 59, 48, 0.12)",
    },
    revertBtnText: {
      color: "#FF3B30",
      fontSize: 10.5,
      fontWeight: "700",
    },

    /* Assign Form Box */
    assignBox: {
      backgroundColor: colors.background,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 14,
    },
    assignActionRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: 10,
    },
    assignSubmitBtn: {
      backgroundColor: "#E91E63",
      borderRadius: 12,
      paddingHorizontal: 18,
      paddingVertical: 11,
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },
    assignSubmitBtnDisabled: {
      opacity: 0.5,
    },
    assignSubmitText: {
      color: "#FFFFFF",
      fontSize: 13.5,
      fontWeight: "700",
    },
    noticeBox: {
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 9,
      borderWidth: 1,
    },
    noticeSuccess: {
      backgroundColor: "rgba(52, 199, 89, 0.12)",
      borderColor: "rgba(52, 199, 89, 0.35)",
    },
    noticeError: {
      backgroundColor: "rgba(255, 59, 48, 0.12)",
      borderColor: "rgba(255, 59, 48, 0.35)",
    },
    noticeText: {
      color: colors.ink,
      fontSize: 12.5,
      fontWeight: "600",
    },

    /* 12-Workout Catalog Grid */
    catalogGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
    },
    catalogCard: {
      flexGrow: 1,
      flexBasis: 290,
      maxWidth: 420,
      backgroundColor: colors.background,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
      gap: 10,
      justifyContent: "space-between",
      position: "relative",
      overflow: "hidden",
    },
    catalogCardActive: {
      borderColor: "#E91E63",
      borderWidth: 1.5,
    },
    catalogTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    categoryBadge: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      backgroundColor: "rgba(0, 122, 255, 0.14)",
    },
    categoryBadgeText: {
      color: "#007AFF",
      fontSize: 11,
      fontWeight: "700",
    },
    durationText: {
      color: colors.textSecondary,
      fontSize: 11.5,
      fontWeight: "600",
    },
    catalogTitle: {
      color: colors.ink,
      fontSize: 16,
      fontWeight: "800",
    },
    catalogGoal: {
      color: colors.textSecondary,
      fontSize: 12.5,
    },
    exercisePreviewList: {
      gap: 5,
      paddingTop: 4,
    },
    exercisePreviewRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    exercisePreviewName: {
      color: colors.ink,
      fontSize: 12,
      fontWeight: "600",
      flex: 1,
    },
    exercisePreviewSets: {
      color: colors.textSecondary,
      fontSize: 11.5,
      fontWeight: "600",
    },
    catalogFooter: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    secondaryBtn: {
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 9,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    secondaryBtnText: {
      color: colors.ink,
      fontSize: 12,
      fontWeight: "600",
    },
    primarySmallBtn: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 9,
      backgroundColor: "#E91E63",
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    primarySmallBtnText: {
      color: "#FFFFFF",
      fontSize: 12,
      fontWeight: "700",
    },
  });
