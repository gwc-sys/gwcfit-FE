import { Platform } from "react-native";
import {
  BASE_COLORS,
  ALPHA,
  pulseFitColors,
  palette,
  colors,
  lightColors,
  lightThemeColors,
  darkThemeColors,
  getThemeColors,
  type AppColorScheme,
  type AppThemeMode,
  type ThemeColors,
} from "../../../theme/colors";

export {
  BASE_COLORS,
  ALPHA,
  pulseFitColors,
  palette,
  colors,
  lightColors,
  lightThemeColors,
  darkThemeColors,
  getThemeColors,
  type AppColorScheme,
  type AppThemeMode,
  type ThemeColors,
};

export const controlMetrics = {
  minimumTouchSize: Platform.OS === "android" ? 48 : 44,
  inputHeight: 54,
  focusBorderWidth: 2,
  iconSize: 22
} as const;

export const spacing = {
  // canonical names (legacy compatibility with existing code)
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 24,

  // extended scale
  '32': 32,
  '40': 40,
  '48': 48,
  '64': 64,

  // explicit s-prefixed names
  s4: 4,
  s8: 8,
  s12: 12,
  s16: 16,
  s20: 20,
  s24: 24,
  s32: 32,
  s40: 40,
  s48: 48,
  s64: 64
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 22,
  card: 16, // Apple grouped mobile surfaces
  container: 22, // large container & sheets
  pill: 999
};

export const font = {
  regular: Platform.select({ ios: undefined, android: undefined }),
  medium: Platform.select({ ios: undefined, android: undefined }),
  bold: Platform.select({ ios: undefined, android: undefined })
};

export const semanticTypography = {
  pageTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: "700" as const,
    letterSpacing: -0.6
  },
  sectionHeading: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600" as const,
    letterSpacing: -0.35
  },
  cardHeading: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600" as const,
    letterSpacing: -0.2
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "400" as const
  },
  buttonLabel: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600" as const
  },
  secondaryText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "400" as const
  },
  caption: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "400" as const
  },
  footnote: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "500" as const
  },
  dashboardMetric: {
    fontSize: 32,
    lineHeight: 38,
    fontWeight: "700" as const,
    letterSpacing: -0.6,
    fontVariant: ["tabular-nums"] as ("tabular-nums")[]
  }
} as const;

export const typography = {
  // primary headings
  title: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: "700" as const
  },
  h1: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: "700" as const
  },
  h2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "600" as const
  },
  h3: {
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "600" as const
  },
  cardNumber: {
    fontSize: 36,
    lineHeight: 44,
    fontWeight: "700" as const
  },
  cardTitle: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600" as const
  },
  body: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "400" as const
  },
  small: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "400" as const
  }
};

export const shadows = {
  soft:
    Platform.OS === "web"
      ? { boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.08,
          shadowRadius: 12,
          elevation: 2
        },
  card:
    Platform.OS === "web"
      ? { boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.06,
          shadowRadius: 6,
          elevation: 1
        },
  button:
    Platform.OS === "web"
      ? { boxShadow: "none" }
      : {
          shadowColor: "#000000",
          shadowOpacity: 0,
          shadowRadius: 0,
          elevation: 0
        },
  subtle:
    Platform.OS === "web"
      ? { boxShadow: "0 1px 2px rgba(0,0,0,0.04)" }
      : {
          shadowColor: "#000000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.06,
          shadowRadius: 2,
          elevation: 1
        },
  none: Platform.OS === "web" ? { boxShadow: "none" } : { shadowOpacity: 0, elevation: 0 }
};

export const layout = {
  screenPadding: 24,
  compactScreenPadding: 16,
  phoneScreenPadding: 20,
  bottomBarHeight: 60,
  floatingTabBarOffset: 120,
  maxReadableWidth: 1100,
  maxFormWidth: 680,
  maxDashboardWidth: 1040
};

export const breakpoints = {
  mobile: 0,
  tablet: 768,
  desktop: 1024
};

export const contentWidths = {
  dashboard: layout.maxDashboardWidth,
  screen: layout.maxReadableWidth
};

export function getResponsiveScreenPadding(width: number) {
  if (width < 360) return 14;
  if (width < 400) return layout.compactScreenPadding;
  if (width < breakpoints.tablet) return layout.phoneScreenPadding;
  return layout.screenPadding;
}

export function fluidClamp(width: number, min: number, standard: number, max: number): number {
  const safeWidth = Math.max(320, width || 390);
  if (safeWidth <= 320) return min;
  if (safeWidth >= 440) return max;
  if (safeWidth <= 390) {
    const ratio = (safeWidth - 320) / (390 - 320);
    return Math.round((min + (standard - min) * ratio) * 10) / 10;
  }
  const ratio = (safeWidth - 390) / (440 - 390);
  return Math.round((standard + (max - standard) * ratio) * 10) / 10;
}

export type MobileViewportMetrics = {
  width: number;
  height: number;
  isUltraCompact: boolean;
  isCompact: boolean;
  isStandard: boolean;
  isLargePhone: boolean;
  isTallAspect: boolean;
  horizontalPadding: number;
  cardPadding: number;
  gridGap: number;
  heroTitleSize: number;
  sectionTitleSize: number;
  metricValueSize: number;
  touchTargetMin: number;
  safeTopPadding: number;
  safeBottomPadding: number;
};

export function getMobileViewportMetrics(
  width: number,
  height = 844,
  insets?: { top?: number; bottom?: number; left?: number; right?: number } | null
): MobileViewportMetrics {
  const safeW = Math.max(320, width || 390);
  const safeH = Math.max(480, height || 844);
  const isUltraCompact = safeW < 360;
  const isCompact = safeW < 380;
  const isStandard = safeW >= 375 && safeW <= 395;
  const isLargePhone = safeW >= 412;
  const isTallAspect = safeH / safeW >= 2.1;

  const basePad = isUltraCompact ? 12 : isCompact ? 14 : isLargePhone ? 18 : 16;
  const horizontalInset = Math.max(insets?.left ?? 0, insets?.right ?? 0);

  return {
    width: safeW,
    height: safeH,
    isUltraCompact,
    isCompact,
    isStandard,
    isLargePhone,
    isTallAspect,
    horizontalPadding: Math.max(basePad, horizontalInset + 10),
    cardPadding: isUltraCompact ? 13 : isCompact ? 15 : 18,
    gridGap: isUltraCompact ? 8 : isCompact ? 10 : 12,
    heroTitleSize: fluidClamp(safeW, 26, 32, 34),
    sectionTitleSize: fluidClamp(safeW, 16, 18, 20),
    metricValueSize: fluidClamp(safeW, 19, 23, 25),
    touchTargetMin: controlMetrics.minimumTouchSize,
    safeTopPadding: Math.max(insets?.top ?? 0, 6),
    safeBottomPadding: Math.max(insets?.bottom ?? 0, 16) + 20
  };
}

export type ScreenContentWidth = keyof typeof contentWidths | number | "none";

export function resolveContentMaxWidth(width: number, maxWidth: ScreenContentWidth = "dashboard") {
  if (maxWidth === "none" || width < breakpoints.tablet) return undefined;
  if (typeof maxWidth === "number") return maxWidth;
  return contentWidths[maxWidth];
}

export function getResponsiveColumns(width: number, maxColumns = 3) {
  if (width < 768) return 1;
  if (width < 1024) return Math.min(2, maxColumns);
  return maxColumns;
}

export function getResponsiveScale(width: number) {
  if (width < 360) return 0.94;
  if (width < 768) return 0.98;
  if (width < 1024) return 1.02;
  return 1.04;
}

export function getResponsiveSpacing(width: number, base: number) {
  return Math.round(base * getResponsiveScale(width));
}

export function getResponsiveFontSize(width: number, base: number, compact?: number, wide?: number) {
  if (width < 360 && compact !== undefined) return compact;
  if (width >= 1024 && wide !== undefined) return wide;
  // Modest viewport scaling supplements native Dynamic Type; it never replaces it.
  const scale = width < 390 ? Math.max(0.96, width / 390) : Math.min(1.12, 1 + (width - 390) / 5000);
  return Math.round(base * scale * 10) / 10;
}

export function getResponsiveBottomInset(width: number, bottomInset: number) {
  return Math.max(24, bottomInset + 16);
}

export type FloatingTabBarVariant = "main" | "member";

export type FloatingTabBarMetrics = {
  activeSize: number;
  bottom: number;
  centerSize: number;
  compact: boolean;
  height: number;
  left: number;
  width: number;
};

export function getFloatingTabBarMetrics(
  width: number,
  bottomInset: number,
  variant: FloatingTabBarVariant = "main"
): FloatingTabBarMetrics {
  const viewportWidth = Math.max(width, 0);
  const compact = viewportWidth < 380;
  const horizontalGutter = viewportWidth < 320 ? spacing.sm : compact ? spacing.md : spacing.lg;
  const maxWidth = variant === "member" ? 760 : 1120;
  const availableWidth = Math.max(0, viewportWidth - horizontalGutter * 2);
  const tabBarWidth = Math.min(availableWidth, maxWidth);
  const bottom = Platform.OS === "web" ? (compact ? 14 : 18) : Math.max(12, bottomInset + (compact ? 8 : 12));
  const height = variant === "member" ? (compact ? 78 : 88) : compact ? 72 : layout.bottomBarHeight;

  return {
    activeSize: compact ? 42 : 50,
    bottom,
    centerSize: compact ? 56 : 64,
    compact,
    height,
    left: Math.max(horizontalGutter, Math.round((viewportWidth - tabBarWidth) / 2)),
    width: tabBarWidth
  };
}

export const radius = radii;

export const type = {
  hero: 36,
  h1: typography.h1.fontSize,
  h2: typography.h2.fontSize,
  h3: typography.h3.fontSize,
  body: typography.body.fontSize,
  small: typography.small.fontSize
};

/**
 * Exact approved 8-color PulseFit base tokens for mobile screens & glass derivation.
 * Kept local in addition to BASE_COLORS so isolated mobile suites always resolve cleanly.
 */
export const MOBILE_PALETTE = {
  lightBackground: "#F2F2F7",
  lightSurface: "#FFFFFF",
  lightText: "#000000",
  darkBackground: "#000000",
  darkSurface: "#1C1C1E",
  darkText: "#FFFFFF",
  accent: "#E91E63",
  link: "#007AFF",
  success: "#34C759",
  error: "#FF3B30",
} as const;

export type MobileGlassTokens = {
  regularBg: string;
  clearBg: string;
  tintedBg: string;
  opaqueBg: string;
  rimBorder: string;
  tintedBorder: string;
  specularColors: readonly [string, string, string];
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  hairline: string;
  trackBg: string;
  scrim: string;
  activePillBg: string;
  activePillBorder: string;
  floatingShadow: {
    shadowColor: string;
    shadowOffset: { width: number; height: number };
    shadowOpacity: number;
    shadowRadius: number;
    elevation: number;
  };
};

export function getMobileGlassTokens(
  isDark: boolean,
  options?: { reduceTransparency?: boolean },
): MobileGlassTokens {
  const reduceTransparency = Boolean(options?.reduceTransparency);
  const opaqueBg = isDark ? MOBILE_PALETTE.darkSurface : MOBILE_PALETTE.lightSurface;

  return {
    regularBg: reduceTransparency
      ? opaqueBg
      : isDark
        ? "rgba(28, 28, 30, 0.84)"
        : "rgba(255, 255, 255, 0.86)",
    clearBg: reduceTransparency
      ? opaqueBg
      : isDark
        ? "rgba(28, 28, 30, 0.66)"
        : "rgba(255, 255, 255, 0.72)",
    tintedBg: reduceTransparency
      ? isDark
        ? "rgba(233, 30, 99, 0.24)"
        : "rgba(233, 30, 99, 0.14)"
      : isDark
        ? "rgba(233, 30, 99, 0.20)"
        : "rgba(233, 30, 99, 0.12)",
    opaqueBg,
    rimBorder: reduceTransparency
      ? isDark
        ? "rgba(255, 255, 255, 0.28)"
        : "rgba(0, 0, 0, 0.18)"
      : isDark
        ? "rgba(255, 255, 255, 0.15)"
        : "rgba(0, 0, 0, 0.08)",
    tintedBorder: isDark
      ? "rgba(233, 30, 99, 0.38)"
      : "rgba(233, 30, 99, 0.28)",
    specularColors: isDark
      ? ["rgba(255, 255, 255, 0.16)", "rgba(255, 255, 255, 0.03)", "rgba(255, 255, 255, 0)"]
      : ["rgba(255, 255, 255, 0.78)", "rgba(255, 255, 255, 0.16)", "rgba(255, 255, 255, 0)"],
    textPrimary: isDark ? MOBILE_PALETTE.darkText : MOBILE_PALETTE.lightText,
    textSecondary: isDark ? "rgba(255, 255, 255, 0.70)" : "rgba(0, 0, 0, 0.62)",
    textTertiary: isDark ? "rgba(255, 255, 255, 0.54)" : "rgba(0, 0, 0, 0.48)",
    hairline: isDark ? "rgba(255, 255, 255, 0.10)" : "rgba(0, 0, 0, 0.08)",
    trackBg: isDark ? "rgba(255, 255, 255, 0.09)" : "rgba(0, 0, 0, 0.06)",
    scrim: isDark ? "rgba(0, 0, 0, 0.62)" : "rgba(0, 0, 0, 0.34)",
    activePillBg: isDark ? "rgba(233, 30, 99, 0.18)" : "rgba(233, 30, 99, 0.12)",
    activePillBorder: isDark ? "rgba(233, 30, 99, 0.34)" : "rgba(233, 30, 99, 0.24)",
    floatingShadow: {
      shadowColor: "#000000",
      shadowOffset: { width: 0, height: isDark ? 8 : 6 },
      shadowOpacity: isDark ? 0.36 : 0.10,
      shadowRadius: isDark ? 18 : 14,
      elevation: isDark ? 10 : 6,
    },
  };
}

export type MobileSemanticPalette = {
  isDark: boolean;
  background: string;
  surface: string;
  surfaceInset: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  border: string;
  hairline: string;
  track: string;
  accent: string;
  accentSoft: string;
  accentBorder: string;
  link: string;
  linkSoft: string;
  linkBorder: string;
  success: string;
  successSoft: string;
  successBorder: string;
  error: string;
  errorSoft: string;
  errorBorder: string;
  white: string;
};

/**
 * Provides full Light & Dark semantic colors for mobile screens strictly derived
 * from the 8 approved PulseFit base colors + black/white opacities.
 */
export function getMobileSemanticPalette(isDark: boolean): MobileSemanticPalette {
  return {
    isDark,
    background: isDark ? MOBILE_PALETTE.darkBackground : MOBILE_PALETTE.lightBackground,
    surface: isDark ? MOBILE_PALETTE.darkSurface : MOBILE_PALETTE.lightSurface,
    surfaceInset: isDark ? "rgba(255, 255, 255, 0.05)" : MOBILE_PALETTE.lightBackground,
    textPrimary: isDark ? MOBILE_PALETTE.darkText : MOBILE_PALETTE.lightText,
    textSecondary: isDark ? "rgba(255, 255, 255, 0.70)" : "rgba(0, 0, 0, 0.62)",
    textTertiary: isDark ? "rgba(255, 255, 255, 0.54)" : "rgba(0, 0, 0, 0.48)",
    border: isDark ? "rgba(255, 255, 255, 0.10)" : "rgba(0, 0, 0, 0.08)",
    hairline: isDark ? "rgba(255, 255, 255, 0.08)" : "rgba(0, 0, 0, 0.07)",
    track: isDark ? "rgba(255, 255, 255, 0.10)" : "rgba(0, 0, 0, 0.07)",
    accent: MOBILE_PALETTE.accent,
    accentSoft: isDark ? "rgba(233, 30, 99, 0.16)" : "rgba(233, 30, 99, 0.10)",
    accentBorder: isDark ? "rgba(233, 30, 99, 0.34)" : "rgba(233, 30, 99, 0.24)",
    link: MOBILE_PALETTE.link,
    linkSoft: isDark ? "rgba(0, 122, 255, 0.16)" : "rgba(0, 122, 255, 0.10)",
    linkBorder: isDark ? "rgba(0, 122, 255, 0.34)" : "rgba(0, 122, 255, 0.24)",
    success: MOBILE_PALETTE.success,
    successSoft: isDark ? "rgba(52, 199, 89, 0.16)" : "rgba(52, 199, 89, 0.11)",
    successBorder: isDark ? "rgba(52, 199, 89, 0.34)" : "rgba(52, 199, 89, 0.26)",
    error: MOBILE_PALETTE.error,
    errorSoft: isDark ? "rgba(255, 59, 48, 0.16)" : "rgba(255, 59, 48, 0.10)",
    errorBorder: isDark ? "rgba(255, 59, 48, 0.34)" : "rgba(255, 59, 48, 0.24)",
    white: MOBILE_PALETTE.lightSurface,
  };
}

/**
 * Checks whether the current runtime can render native Apple Liquid Glass (iOS 26+).
 */
export function isIosLiquidGlassOS(
  platformOS: string = Platform.OS,
  platformVersion: string | number | undefined = Platform.Version,
): boolean {
  if (platformOS !== "ios") return false;
  const major = parseInt(String(platformVersion ?? "0").split(".")[0] ?? "0", 10);
  return Number.isFinite(major) && major >= 26;
}

export default {};
