import { StyleSheet } from "react-native";
import { controlMetrics, getMobileGlassTokens } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";
import { adaptPageStyles } from "../adaptPageStyles";

const navigationStyles = (colors: ThemeColors, bottomInset: number) => {
  const isDark = colors.background === "#000000";
  const glass = getMobileGlassTokens(isDark);
  return adaptPageStyles(
    StyleSheet.create({
      tabBar: {
        position: "absolute",
        left: 14,
        right: 14,
        bottom: Math.max(bottomInset, 12),
        height: 64,
        borderRadius: 32,
        backgroundColor: glass.regularBg,
        borderWidth: 1,
        borderColor: glass.rimBorder,
        paddingTop: 6,
        paddingBottom: 6,
        ...glass.floatingShadow,
      },
      tabBarItem: {
        minHeight: controlMetrics.minimumTouchSize,
        paddingVertical: 2,
        paddingHorizontal: 0,
      },
      tabLabel: {
        fontSize: 10,
        fontWeight: "600",
        letterSpacing: -0.2,
        marginTop: 2,
        textAlign: "center",
      },
      activeTab: {
        width: 38,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 15,
        backgroundColor: glass.activePillBg,
      },
      memberTabItem: {
        minHeight: controlMetrics.minimumTouchSize,
        paddingVertical: 2,
      },
      memberTabLabel: { fontSize: 11, fontWeight: "600" },
      centerTabLabel: { fontSize: 11, fontWeight: "600" },
      memberActiveTab: {
        width: 38,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 15,
        backgroundColor: glass.activePillBg,
      },
      centerWorkoutTab: {
        width: 38,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 15,
        backgroundColor: glass.activePillBg,
      },
    }),
  );
};

export const createStyles = (colors: ThemeColors, width: number, bottomInset: number) => {
  const base = navigationStyles(colors, bottomInset);
  const compact = width > 0 && width < 360;
  return {
    ...base,
    tabLabel: { ...base.tabLabel, fontSize: compact ? 9.5 : 10 },
  };
};

export const createMemberTabStyles = (colors: ThemeColors, width: number, bottomInset: number) => {
  const base = navigationStyles(colors, bottomInset);
  const compact = width > 0 && width < 360;
  const labelSize = compact ? 9.5 : 10.5;
  return {
    ...base,
    memberTabLabel: { ...base.memberTabLabel, fontSize: labelSize, fontWeight: "600" as const },
    centerTabLabel: { ...base.centerTabLabel, fontSize: labelSize, fontWeight: "600" as const },
  };
};
