import { controlMetrics, getMobileGlassTokens, getResponsiveFontSize } from "../theme/theme";
import { StyleSheet } from "react-native";
import type { ThemeColors } from "../theme/theme";

export const createWorkspaceChromeStyles = (c: ThemeColors, width: number) => {
  const gutter = width < 380 ? 16 : width >= 768 ? 28 : 20;
  const isDark = c.background === "#000000";
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    root: { backgroundColor: c.background },
    dashboardContent: { paddingBottom: 136, flexGrow: 1 },
    pageContent: { flex: 1 },
    navigationBar: { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: gutter, paddingVertical: 10, borderBottomWidth: 0, borderBottomColor: glass.hairline },
    brand: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0 },
    brandMark: { width: 34, height: 34, borderRadius: 12, backgroundColor: c.primarySoft, alignItems: "center", justifyContent: "center" },
    identity: { flex: 1, minWidth: 0 },
    brandName: { fontSize: getResponsiveFontSize(width, 16), lineHeight: getResponsiveFontSize(width, 21), fontWeight: "700", letterSpacing: -0.4, color: c.ink },
    role: { fontSize: 12, lineHeight: 17, color: glass.textSecondary },
    iconButton: { width: controlMetrics.minimumTouchSize, height: controlMetrics.minimumTouchSize, alignItems: "center", justifyContent: "center", borderRadius: 22, backgroundColor: glass.regularBg, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.rimBorder },
    notificationDot: { position: "absolute", top: 6, right: 6, width: 7, height: 7, borderRadius: 4, backgroundColor: c.primary, borderWidth: 1.5, borderColor: c.background },
    accountButton: { width: controlMetrics.minimumTouchSize, height: controlMetrics.minimumTouchSize, borderRadius: 22, backgroundColor: c.primarySoft, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.tintedBorder, alignItems: "center", justifyContent: "center", minHeight: controlMetrics.minimumTouchSize },
    accountInitials: { color: c.primary, fontSize: 14, fontWeight: "700" },
    ownerAccountTrigger: { backgroundColor: glass.regularBg, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.rimBorder },
    overview: { paddingHorizontal: gutter, paddingTop: 22, paddingBottom: 18, gap: 4 },
    eyebrow: { color: glass.textSecondary, fontSize: 11, lineHeight: 16, letterSpacing: 1.2, fontWeight: "600" },
    title: { fontSize: getResponsiveFontSize(width, 32), lineHeight: getResponsiveFontSize(width, 38), fontWeight: "700", letterSpacing: -0.8, color: c.ink },
    subtitle: { fontSize: 15, lineHeight: 21, color: glass.textSecondary },
    toolbar: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
    dateButton: { minHeight: controlMetrics.minimumTouchSize, flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 12, borderRadius: 999, backgroundColor: glass.regularBg, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.rimBorder },
    dateText: { color: c.ink, fontSize: 14, fontWeight: "600", flexShrink: 1 },
    addButton: { minHeight: controlMetrics.minimumTouchSize, flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 14, borderRadius: 999, backgroundColor: c.primaryButton },
    addText: { color: c.white, fontSize: 15, fontWeight: "600" },
    dashboardBody: { gap: 18, paddingHorizontal: gutter, width: "100%", maxWidth: 1120, alignSelf: "center" },
    screenBody: { flex: 1, minHeight: 0 },
    searchBar: { minHeight: 46, flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: gutter, marginVertical: 10, paddingLeft: 14, paddingRight: 6, borderRadius: 999, backgroundColor: glass.regularBg, borderWidth: StyleSheet.hairlineWidth, borderColor: glass.rimBorder },
    searchInput: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 16, color: c.ink },
    clearButton: { width: controlMetrics.minimumTouchSize, height: controlMetrics.minimumTouchSize, alignItems: "center", justifyContent: "center" },
    trainerDate: { minHeight: controlMetrics.minimumTouchSize, flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: gutter, marginBottom: 14 },
    pressed: { opacity: 0.7 }
  });
};
