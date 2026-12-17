import { useMemo } from "react";
import { StyleSheet, Text } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import {
  controlMetrics,
  getMobileGlassTokens,
  radius,
  spacing,
  typography,
} from "../theme/theme";
import type { ThemeColors } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

type SegmentedControlProps<T extends string> = {
  options: T[];
  value: T;
  onChange: (value: T) => void;
  accentColor?: string;
  activeBackgroundColor?: string;
};

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accentColor,
  activeBackgroundColor,
}: SegmentedControlProps<T>) {
  const { colors, isDark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <AdaptiveGlassSurface
      variant="regular"
      shape="rounded"
      cornerRadius={16}
      interactive
      style={styles.shell}
      contentStyle={styles.wrap}
    >
      {options.map((option) => {
        const active = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={option}
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) triggerHaptic("selection", { reduceMotion });
              onChange(option);
            }}
            style={({ pressed }) => [
              styles.item,
              active && styles.active,
              active && activeBackgroundColor
                ? { backgroundColor: activeBackgroundColor }
                : null,
              pressed && !active && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.label,
                active && styles.activeLabel,
                active && accentColor ? { color: accentColor } : null,
              ]}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
    </AdaptiveGlassSurface>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    shell: {
      width: "100%",
    },
    wrap: {
      flexDirection: "row",
      padding: 4,
      flexWrap: "wrap",
      gap: 4,
    },
    item: {
      flex: 1,
      minHeight: controlMetrics.minimumTouchSize,
      flexBasis: 80,
      borderRadius: radius.md - 2,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
    },
    active: {
      backgroundColor: isDark ? "rgba(255, 255, 255, 0.14)" : colors.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: isDark ? "rgba(255, 255, 255, 0.18)" : "rgba(0, 0, 0, 0.06)",
      shadowColor: "#000000",
      shadowOpacity: isDark ? 0.28 : 0.08,
      shadowOffset: { width: 0, height: 2 },
      shadowRadius: 6,
      elevation: isDark ? 3 : 2,
    },
    pressed: {
      opacity: 0.72,
    },
    label: {
      textAlign: "center",
      maxWidth: "100%",
      color: glass.textSecondary,
      ...typography.small,
      fontWeight: "600",
    },
    activeLabel: {
      color: colors.ink,
      fontWeight: "700",
    },
  });
};
