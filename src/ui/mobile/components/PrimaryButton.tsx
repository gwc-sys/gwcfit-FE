import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { ActivityIndicator, StyleProp, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import {
  controlMetrics,
  getMobileGlassTokens,
  radius,
  shadows,
  spacing,
  typography,
} from "../theme/theme";
import type { ThemeColors } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

type IconName = keyof typeof Ionicons.glyphMap;

type PrimaryButtonProps = {
  label?: string;
  title?: string;
  onPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "glass" | "dark" | "danger";
  icon?: ReactNode | IconName;
  style?: StyleProp<ViewStyle>;
  foregroundColor?: string;
};

export function PrimaryButton({
  label,
  title,
  onPress,
  disabled = false,
  loading = false,
  variant = "primary",
  icon,
  style,
  foregroundColor,
}: PrimaryButtonProps) {
  const { colors, isDark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const text = label ?? title ?? "";
  const compact = width < 390;
  const buttonHeight = compact ? 48 : 52;
  const buttonPadding = compact ? 16 : 20;
  const labelSize = 17;
  const iconColor = disabled
    ? colors.muted
    : foregroundColor ??
      (variant === "ghost"
        ? colors.primary
        : variant === "secondary" || variant === "glass"
          ? colors.ink
          : colors.white);
  const iconNode =
    typeof icon === "string" ? (
      <Ionicons name={icon as IconName} size={20} color={iconColor} />
    ) : (
      icon
    );

  const handlePress = onPress
    ? () => {
        triggerHaptic(variant === "danger" ? "warning" : variant === "primary" ? "light" : "selection", {
          reduceMotion,
        });
        onPress();
      }
    : undefined;

  const innerContent = loading ? (
    <ActivityIndicator color={iconColor} />
  ) : (
    <View style={styles.content}>
      {iconNode}
      <Text
        style={[
          styles.label,
          { fontSize: labelSize },
          variant === "primary" && styles.primaryLabel,
          (variant === "secondary" || variant === "glass") && styles.secondaryLabel,
          variant === "ghost" && styles.ghostLabel,
          variant === "dark" && styles.darkLabel,
          foregroundColor ? { color: foregroundColor } : null,
          disabled && styles.disabledLabel,
        ]}
      >
        {text}
      </Text>
    </View>
  );

  if (variant === "glass") {
    return (
      <AdaptiveGlassSurface
        variant="regular"
        shape="rounded"
        cornerRadius={radius.md}
        interactive={!disabled && !loading}
        style={[styles.glassWrapper, disabled && styles.disabled, style]}
      >
        <Pressable
          accessibilityLabel={text}
          accessibilityRole="button"
          accessibilityState={{ disabled: disabled || loading, busy: loading }}
          disabled={disabled || loading}
          hitSlop={4}
          onPress={handlePress}
          style={({ pressed }) => [
            styles.glassPressable,
            { minHeight: buttonHeight, paddingHorizontal: buttonPadding },
            loading && { opacity: 0.75 },
            pressed &&
              !disabled &&
              (reduceMotion ? styles.pressedReducedMotion : styles.pressed),
          ]}
        >
          {innerContent}
        </Pressable>
      </AdaptiveGlassSurface>
    );
  }

  return (
    <Pressable
      accessibilityLabel={text}
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      hitSlop={4}
      onPress={onPress}
      onPressIn={
        onPress && !disabled && !loading
          ? () =>
              triggerHaptic(variant === "danger" ? "warning" : "light", {
                reduceMotion,
              })
          : undefined
      }
      style={({ pressed }) => [
        styles.base,
        { minHeight: buttonHeight, paddingHorizontal: buttonPadding },
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        variant === "ghost" && styles.ghost,
        variant === "dark" && styles.dark,
        variant === "danger" && styles.danger,
        disabled && styles.disabled,
        loading && { opacity: 0.75 },
        pressed &&
          !disabled &&
          (reduceMotion ? styles.pressedReducedMotion : styles.pressed),
        style,
      ]}
    >
      {innerContent}
    </Pressable>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    base: {
      minHeight: 54,
      minWidth: controlMetrics.minimumTouchSize,
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: "transparent",
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      paddingHorizontal: 20,
      paddingVertical: spacing.sm,
      overflow: "hidden",
    },
    glassWrapper: {
      minWidth: controlMetrics.minimumTouchSize,
    },
    glassPressable: {
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      paddingVertical: spacing.sm,
    },
    primary: {
      backgroundColor: colors.primaryButton,
      borderColor: colors.primaryButton,
      ...shadows.none,
    },
    secondary: {
      backgroundColor: colors.surface,
      borderColor: glass.hairline,
    },
    ghost: {
      backgroundColor: "transparent",
      borderColor: glass.hairline,
    },
    dark: {
      backgroundColor: colors.dark,
      borderColor: colors.dark,
    },
    danger: {
      backgroundColor: colors.dangerButton,
      borderColor: colors.dangerButton,
    },
    content: {
      maxWidth: "100%",
      flexShrink: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
    },
    label: {
      flexShrink: 1,
      textAlign: "center",
      color: colors.white,
      ...typography.body,
      fontWeight: "600",
    },
    primaryLabel: {
      color: colors.white,
    },
    secondaryLabel: {
      color: colors.ink,
    },
    ghostLabel: {
      color: colors.primary,
    },
    darkLabel: {
      color: colors.white,
    },
    disabled: {
      backgroundColor: colors.surfaceStrong,
      borderColor: glass.hairline,
      ...shadows.none,
    },
    disabledLabel: {
      color: glass.textSecondary,
    },
    pressed: {
      transform: [{ scale: 0.98 }],
      opacity: 0.88,
    },
    pressedReducedMotion: {
      opacity: 0.88,
    },
  });
};
