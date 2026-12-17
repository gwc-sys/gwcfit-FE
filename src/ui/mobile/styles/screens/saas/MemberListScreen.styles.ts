import { controlMetrics } from "../../../theme/theme";
import { adaptPageStyles } from "../../adaptPageStyles";
import { StyleSheet } from "react-native";
import { radius, spacing, typography } from "../../../theme/theme";
import type { ThemeColors } from "../../../theme/theme";

export const createPlatformDirectoryStyles = (colors: ThemeColors) => adaptPageStyles(StyleSheet.create({
  screen: {
      gap: spacing.lg,
      paddingTop: spacing.md,
      paddingBottom: 32
    },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }, headerActions: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      justifyContent: "flex-start",
      gap: 8,
      flex: undefined,
      width: "100%"
    },
  title: { ...typography.h1, color: colors.ink }, subtitle: { ...typography.body, color: colors.muted, marginTop: spacing.xs },
  platformBadge: { flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.sm, backgroundColor: colors.primarySoft }, platformBadgeText: { ...typography.small, color: colors.primaryDark, fontWeight: "700" },
  search: { minHeight: 50, minWidth: 250, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface }, searchInput: { flex: 1, color: colors.ink, ...typography.body }, headerButton: { minHeight: controlMetrics.minimumTouchSize, flexDirection: "row", alignItems: "center", gap: spacing.xs, borderWidth: 0, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.md, backgroundColor: colors.surface, flexGrow: 1, justifyContent: "center" }, headerButtonText: { ...typography.body, color: colors.ink }, addButton: { minHeight: 50 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }, stat: { flex: 1, minWidth: 190, minHeight: 125, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: spacing.md, backgroundColor: colors.surface }, statIcon: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10
    }, statValue: {
      ...typography.h2,
      color: colors.ink,
      marginTop: 3,
      fontSize: 28,
      lineHeight: 34
    }, statLabel: {
      ...typography.small,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    }, liveText: { ...typography.small, color: colors.success, marginTop: 3 },
  tableCard: {
      gap: 0,
      borderWidth: 0,
      borderColor: colors.border,
      borderRadius: 24,
      overflow: "hidden",
      backgroundColor: colors.surface
    }, filterBar: {
      minHeight: 74,
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "space-between",
      gap: 10,
      padding: 12
    }, filterTabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4
    }, filterTab: { borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: spacing.sm, minHeight: controlMetrics.minimumTouchSize, justifyContent: "center" }, filterTabActive: { backgroundColor: colors.primaryButton }, filterTabText: {
      ...typography.small,
      color: colors.muted,
      fontSize: 13
    }, filterTabTextActive: { color: colors.primaryDark, fontWeight: "800" }, loadedLabel: { ...typography.small, color: colors.muted }, tableHeader: {
      minHeight: 52,
      flexDirection: "row",
      alignItems: "center",
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
      display: "none"
    }, columnHeader: { flex: 1, ...typography.small, color: colors.muted, fontWeight: "700" }, memberColumn: { flex: 1.35 },
  userRow: {
      minHeight: 70,
      flexDirection: "column",
      alignItems: "stretch",
      gap: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: 18
    }, rowPressed: { backgroundColor: colors.primarySoft }, userCell: {
      flex: undefined,
      minWidth: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm
    }, avatar: { width: 34, height: 34, alignItems: "center", justifyContent: "center", borderRadius: 17, backgroundColor: colors.primarySoft }, avatarText: { ...typography.body, color: colors.primaryDark, fontWeight: "800" }, userName: { flex: 1, ...typography.body, color: colors.ink, fontWeight: "700" }, tableCell: {
      flex: undefined,
      minWidth: 0,
      ...typography.small,
      color: colors.ink
    }, actionCell: { flex: undefined, alignItems: "center", alignSelf: "flex-end", minHeight: controlMetrics.minimumTouchSize }, empty: { minHeight: 190, alignItems: "center", justifyContent: "center", gap: spacing.xs }, emptyIcon: { width: 58, height: 58, alignItems: "center", justifyContent: "center", borderRadius: 29, backgroundColor: colors.primarySoft }, emptyTitle: { ...typography.h3, color: colors.ink }, muted: { ...typography.body, color: colors.muted, paddingVertical: spacing.md }, pagination: {
      minHeight: 70,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
      padding: 12
    }, pageButton: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: 8
    }, pageLabel: { ...typography.small, color: colors.muted, minWidth: 80, textAlign: "center" }, error: { ...typography.small, color: colors.danger }, modalBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.72)" }, modal: { width: "100%", maxWidth: 680, maxHeight: "92%", gap: spacing.md, borderRadius: radius.lg, padding: spacing.lg, backgroundColor: colors.surface }, modalHeader: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.md }, modalTitle: { ...typography.h2, color: colors.ink }, modalSubtitle: { ...typography.small, color: colors.muted, marginTop: 3 }, modalField: { gap: spacing.xs }, modalLabel: { ...typography.small, color: colors.ink, fontWeight: "700" }, modalInput: { minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: spacing.sm, color: colors.ink, ...typography.body, backgroundColor: colors.surfaceElevated }, modalOptions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }, modalOption: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, minHeight: controlMetrics.minimumTouchSize }, modalOptionActive: { borderColor: colors.primary, backgroundColor: colors.primary }, modalOptionText: { ...typography.small, color: colors.ink }, modalOptionTextActive: { color: "#FFFFFF", fontWeight: "700" }, modalActions: { flexDirection: "row", gap: spacing.sm }, modalButton: { flex: 1 }, detailList: { borderTopWidth: 1, borderTopColor: colors.border }, detailRow: { minHeight: 42, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border }, detailLabel: { ...typography.small, color: colors.muted }, detailValue: { flex: 1, textAlign: "right", ...typography.small, color: colors.ink, fontWeight: "700" }
}));

export const createReferenceMemberListStyles = (colors: ThemeColors) => adaptPageStyles(StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 12,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "800",
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  headerClaimsBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  claimsDot: {
    position: "absolute",
    top: 7,
    right: 7,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  addMemberButton: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    minHeight: 40,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  addMemberText: {
    fontSize: 13.5,
    fontWeight: "800",
    color: "#FFFFFF",
  },

  /* Pending Claims Alert Strip */
  claimsBanner: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  claimsBannerIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  claimsBannerBody: {
    flex: 1,
    minWidth: 0,
  },
  claimsBannerTitle: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  claimsBannerSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
  claimsCountPill: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  claimsCountText: {
    color: "#FFFFFF",
    fontSize: 11.5,
    fontWeight: "800",
  },

  /* Compact Single-Row 4-Metric Glance Bar */
  glanceCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 6,
  },
  glanceCell: {
    flex: 1,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    gap: 2,
  },
  glanceValue: {
    fontSize: 21,
    lineHeight: 25,
    fontWeight: "800",
    color: colors.textPrimary,
    fontVariant: ["tabular-nums"],
  },
  glanceLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    color: colors.textSecondary,
    textAlign: "center",
  },
  glanceDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.borderSubtle,
  },

  /* Streamlined Search + Utility Row */
  searchToolbarRow: {
    paddingHorizontal: 16,
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchContainer: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    minHeight: controlMetrics.minimumTouchSize,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 13.5,
    paddingVertical: 6,
  },
  pillActionButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    minHeight: controlMetrics.minimumTouchSize,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  pillActionText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },

  /* Filter Pills */
  tabsStripContainer: {
    marginTop: 12,
    marginBottom: 12,
  },
  tabsStrip: {
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tabActive: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    minHeight: 38,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  tabActiveText: {
    color: "#FFFFFF",
    fontSize: 12.5,
    fontWeight: "800",
  },
  tabInactive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    minHeight: 38,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  tabInactiveText: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: "600",
  },

  bannerWrap: {
    paddingHorizontal: 16,
    marginBottom: 8,
    gap: 8,
  },

  /* Clean Member Cards */
  memberCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 18,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    gap: 12,
  },
  memberCardTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 15,
    fontWeight: "800",
  },
  identityBox: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  nameStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  memberName: {
    flexShrink: 1,
    minWidth: 0,
    fontSize: 15.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  contactLine: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },

  /* Plan & Expiry Strip */
  cardInfoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  cardInfoLeft: {
    flex: 1,
    minWidth: 0,
    alignItems: "flex-start",
    gap: 4,
  },
  cardInfoRight: {
    alignItems: "flex-end",
    justifyContent: "center",
    flexShrink: 0,
    gap: 2,
  },
  planBadgePremium: {
    backgroundColor: colors.primary,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  planBadgePremiumText: {
    fontSize: 11,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  planBadgeBasic: {
    backgroundColor: colors.primarySoft,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  planBadgeBasicText: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.primary,
  },
  trainerText: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  expiryDateText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  expirySubText: {
    fontSize: 11.5,
    fontWeight: "700",
  },

  /* 1-Tap Quick-Action Footer Bar */
  cardActionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  actionChipBtn: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
  },
  actionChipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: colors.textPrimary,
  },
  actionIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  actionDeleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255, 59, 48, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 59, 48, 0.28)",
    alignItems: "center",
    justifyContent: "center",
  },

  /* Pagination */
  paginationRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    marginTop: 6,
  },
  pageButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    minHeight: controlMetrics.minimumTouchSize,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  pageButtonDisabled: {
    opacity: 0.45,
  },
  pageButtonText: {
    color: colors.textPrimary,
    fontSize: 13,
    fontWeight: "700",
  },
  pageIndicator: {
    color: colors.textSecondary,
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
}));

export const createStyles = (colors: ThemeColors) =>
  adaptPageStyles(StyleSheet.create({
    screen: {
      gap: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: 32
    },
    screenCompact: {
      gap: spacing.md,
    },
    pageHeader: {
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "space-between",
      gap: 18
    },
    pageTitle: { ...typography.h1, color: colors.ink },
    pageSubtitle: { ...typography.body, color: colors.muted, marginTop: 4 },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flex: undefined,
      justifyContent: "flex-start",
      width: "100%",
      flexWrap: "wrap"
    },
    headerActionsCompact: { flexWrap: "wrap", justifyContent: "flex-start" },
    toolbarSearch: {
      width: "100%",
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      borderRadius: 14,
      borderWidth: 0,
      borderColor: colors.border,
      paddingHorizontal: spacing.sm,
      backgroundColor: colors.surfaceMuted
    },
    headerButton: { minHeight: controlMetrics.minimumTouchSize, flexDirection: "row", alignItems: "center", gap: spacing.xs, borderRadius: radius.sm, borderWidth: 0, borderColor: colors.border, paddingHorizontal: spacing.md, backgroundColor: colors.surface, flexGrow: 1, justifyContent: "center" },
    headerButtonText: { ...typography.small, color: colors.ink },
    addMemberButton: {
      minHeight: 44,
      paddingHorizontal: spacing.md,
      flexGrow: 1
    },
    statsGrid: {
      flexDirection: "row",
      gap: 12,
      flexWrap: "wrap"
    },
    statsGridCompact: { flexWrap: "wrap" },
    statCard: {
      flex: undefined,
      minHeight: 144,
      minWidth: 0,
      flexDirection: "column",
      alignItems: "flex-start",
      gap: 8,
      borderRadius: 20,
      borderWidth: 0,
      borderColor: colors.border,
      padding: 16,
      backgroundColor: colors.surface,
      flexGrow: 1,
      flexBasis: "44%"
    },
    statIcon: {
      width: 32,
      height: 32,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 10
    },
    statLabel: {
      ...typography.small,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 18
    },
    statValue: {
      ...typography.h2,
      color: colors.ink,
      marginTop: 2,
      fontSize: 28,
      lineHeight: 34
    },
    statTrend: {
      ...typography.small,
      color: colors.success,
      marginTop: 3,
      fontSize: 11
    },
    tableCard: {
      borderRadius: 24,
      borderWidth: 0,
      borderColor: colors.border,
      overflow: "hidden",
      backgroundColor: colors.surface
    },
    filterBar: {
      minHeight: 64,
      flexDirection: "column",
      alignItems: "stretch",
      justifyContent: "space-between",
      gap: 10,
      padding: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border
    },
    filterTabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 4
    },
    filterTab: { paddingHorizontal: 10, paddingVertical: spacing.sm, borderRadius: radius.sm, minHeight: controlMetrics.minimumTouchSize, justifyContent: "center" },
    filterTabActive: { backgroundColor: colors.primaryButton },
    filterTabText: {
      ...typography.small,
      color: colors.muted,
      fontSize: 13
    },
    filterTabTextActive: { color: colors.white, fontWeight: "800" },
    tableHeader: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      display: "none"
    },
    columnHeader: { flex: 1, ...typography.small, color: colors.muted },
    memberColumn: { flex: 1.35 },
    actionColumn: { flex: 1.2, textAlign: "center" },
    memberInfo: { flex: undefined, minWidth: controlMetrics.minimumTouchSize, flexDirection: "row", alignItems: "center", gap: spacing.sm, width: "100%", minHeight: 52 },
    memberIdentity: {
      flex: 1,
      minWidth: 0,
      gap: 3
    },
    contactColumn: { flex: 1.2, minWidth: 0 },
    planColumn: { flex: 1, minWidth: 0 },
    trainerColumn: { flex: 1, minWidth: 0 },
    statusColumn: { flex: 0.9, minWidth: 0, alignItems: "flex-start" },
    dateColumn: { flex: 1, minWidth: 0 },
    expiryColumn: { flex: 1, minWidth: 0 },
    cellText: { ...typography.small, color: colors.ink },
    planTag: { alignSelf: "flex-start", maxWidth: "100%", borderRadius: 5, paddingHorizontal: 7, paddingVertical: 4, color: colors.primary, backgroundColor: colors.primarySoft, ...typography.small },
    planName: { ...typography.body, color: colors.ink, fontWeight: "600" },
    expiryDate: { ...typography.body, color: colors.ink, fontWeight: "600" },
    compactLabel: { ...typography.small, color: colors.muted, width: 92 },
    detailColumnCompact: { width: "100%", flex: 0, flexDirection: "row", alignItems: "center", gap: spacing.md },
    expiredText: { color: colors.danger },
    toolbar: {
      flexDirection: "row",
      gap: spacing.sm,
    },
    toolbarCompact: {
      flexDirection: "column",
    },
    searchWrap: {
      flex: 1,
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surface,
    },
    searchInput: {
      flex: 1,
      color: colors.ink,
      ...typography.body,
    },
    sortButton: { minWidth: 74, minHeight: controlMetrics.minimumTouchSize, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignSelf: "flex-end" },
    sortText: {
      ...typography.small,
      color: colors.ink,
    },
    separator: {
      height: spacing.sm,
    },
    memberRow: {
      minHeight: 82,
      flexDirection: "column",
      alignItems: "stretch",
      gap: 16,
      borderBottomWidth: 0,
      borderColor: colors.border,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      backgroundColor: colors.surface,
      padding: 18
    },
    memberRowCompact: {
      flexDirection: "column",
      alignItems: "stretch",
    },
    pressed: {
      opacity: 0.78,
    },
    avatar: {
      width: 50,
      height: 50,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
      backgroundColor: colors.primarySoft,
    },
    avatarText: {
      ...typography.h3,
      color: colors.primaryDark,
    },
    memberBody: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    topLine: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
    memberName: {
      ...typography.h3,
      color: colors.ink,
      flex: undefined,
      fontSize: 17,
      lineHeight: 23,
      fontWeight: "600"
    },
    memberMeta: {
      ...typography.small,
      color: colors.muted,
      fontSize: 13,
      lineHeight: 19
    },
    actions: {
      flexDirection: "row",
      gap: 8,
      flex: undefined,
      justifyContent: "flex-end"
    },
    actionsCompact: {
      flexDirection: "row",
      justifyContent: "flex-end",
    },
    iconButton: { width: controlMetrics.minimumTouchSize, height: controlMetrics.minimumTouchSize, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: colors.surfaceMuted },
    pagination: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.sm,
      padding: 12
    },
    paginationCompact: {
      flexDirection: "row",
      alignItems: "center"
    },
    pageButton: {
      flex: 1,
      minHeight: 44,
      paddingHorizontal: 8
    },
    pageLabel: {
      ...typography.small,
      color: colors.muted,
      minWidth: 64,
      textAlign: "center",
    },
  }));
