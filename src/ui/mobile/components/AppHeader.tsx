import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import { controlMetrics, getMobileGlassTokens, getResponsiveFontSize, radius, spacing, typography } from "../theme/theme";
import type { ThemeColors } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

type AppHeaderProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightIcon?: keyof typeof Ionicons.glyphMap;
  onRightPress?: () => void;
  light?: boolean;
};

export function AppHeader({
  title,
  subtitle,
  onBack,
  rightIcon,
  onRightPress,
  light,
}: AppHeaderProps) {
  const { colors, isDark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const iconColor = light ? colors.white : colors.primary;

  return (
    <View style={styles.row}>
      {onBack ? (
        <AdaptiveGlassSurface
          variant={light ? "clear" : "regular"}
          shape="circle"
          interactive
          style={styles.glassButtonShell}
        >
          <Pressable
            accessibilityLabel="Go back"
            accessibilityRole="button"
            onPress={() => {
              triggerHaptic("light", { reduceMotion });
              onBack();
            }}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={22} color={iconColor} />
          </Pressable>
        </AdaptiveGlassSurface>
      ) : (
        <View style={styles.placeholder} />
      )}
      <View style={styles.center}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[
            styles.title,
            { fontSize: getResponsiveFontSize(width, typography.h3.fontSize) },
            light && styles.lightText,
          ]}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.subtitle, light && styles.lightSub]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightIcon ? (
        <AdaptiveGlassSurface
          variant={light ? "clear" : "regular"}
          shape="circle"
          interactive
          style={styles.glassButtonShell}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title} action`}
            onPress={() => {
              triggerHaptic("light", { reduceMotion });
              onRightPress?.();
            }}
            style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          >
            <Ionicons name={rightIcon} size={22} color={iconColor} />
          </Pressable>
        </AdaptiveGlassSurface>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    row: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: spacing.md,
    },
    glassButtonShell: {
      borderRadius: radius.pill,
    },
    iconButton: {
      width: controlMetrics.minimumTouchSize,
      height: controlMetrics.minimumTouchSize,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: radius.pill,
    },
    pressed: {
      opacity: 0.72,
    },
    placeholder: {
      width: controlMetrics.minimumTouchSize,
      height: controlMetrics.minimumTouchSize,
    },
    center: {
      flex: 1,
      minWidth: 0,
      alignItems: "center",
    },
    title: {
      ...typography.h3,
      letterSpacing: -0.3,
      color: colors.ink,
    },
    subtitle: {
      ...typography.small,
      color: glass.textSecondary,
      marginTop: 2,
    },
    lightText: {
      color: colors.white,
    },
    lightSub: {
      color: "rgba(255,255,255,0.78)",
    },
  });
};
