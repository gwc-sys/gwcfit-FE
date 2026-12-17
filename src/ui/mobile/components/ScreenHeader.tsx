import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useMemo } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import {
  controlMetrics,
  getMobileGlassTokens,
  getResponsiveFontSize,
  semanticTypography,
} from "../theme/theme";
import type { ThemeColors } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

type ScreenHeaderProps = {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onBack?: () => void;
  actionIcon?: keyof typeof Ionicons.glyphMap;
  onAction?: () => void;
  actionLabel?: string;
};

export function ScreenHeader({
  title,
  subtitle,
  onBack,
  actionIcon,
  onAction,
  actionLabel,
}: ScreenHeaderProps) {
  const navigation = useNavigation<any>();
  const { colors, isDark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const canAutomaticallyGoBack =
    navigation.getState?.()?.type === "stack" && navigation.canGoBack?.();
  const backHandler =
    onBack ?? (canAutomaticallyGoBack ? () => navigation.goBack() : undefined);

  return (
    <View style={styles.header}>
      {backHandler || (actionIcon && onAction) ? (
        <View style={styles.utilityRow}>
          {backHandler ? (
            <AdaptiveGlassSurface variant="regular" shape="capsule" interactive>
              <Pressable
                accessibilityLabel="Go back"
                accessibilityRole="button"
                onPress={() => {
                  triggerHaptic("light", { reduceMotion });
                  backHandler();
                }}
                style={({ pressed }) => [styles.backPill, pressed && styles.pressed]}
              >
                <Ionicons name="chevron-back" size={20} color={colors.primary} />
                <Text style={styles.backText}>Back</Text>
              </Pressable>
            </AdaptiveGlassSurface>
          ) : null}
          {actionIcon && onAction ? (
            <AdaptiveGlassSurface
              variant="tinted"
              shape="circle"
              interactive
              style={styles.actionShell}
            >
              <Pressable
                accessibilityLabel={actionLabel ?? `${title} action`}
                accessibilityRole="button"
                onPress={() => {
                  triggerHaptic("light", { reduceMotion });
                  onAction();
                }}
                style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}
              >
                <Ionicons name={actionIcon} size={20} color={colors.primary} />
              </Pressable>
            </AdaptiveGlassSurface>
          ) : null}
        </View>
      ) : null}
      <View style={styles.copy}>
        <Text
          accessibilityRole="header"
          style={[
            styles.title,
            {
              fontSize: getResponsiveFontSize(width, 34),
              lineHeight: getResponsiveFontSize(width, 41),
            },
          ]}
        >
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </View>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) => {
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    header: { gap: 10, paddingBottom: 10 },
    utilityRow: {
      minHeight: controlMetrics.minimumTouchSize,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
    },
    copy: { minWidth: 0, gap: 4 },
    title: {
      ...semanticTypography.pageTitle,
      color: colors.ink,
    },
    subtitle: {
      ...semanticTypography.secondaryText,
      color: glass.textSecondary,
    },
    backPill: {
      minHeight: controlMetrics.minimumTouchSize,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingLeft: 10,
      paddingRight: 16,
      gap: 2,
    },
    backText: {
      color: colors.primary,
      fontSize: 16,
      fontWeight: "600",
    },
    actionShell: {
      marginLeft: "auto",
    },
    actionButton: {
      width: controlMetrics.minimumTouchSize,
      height: controlMetrics.minimumTouchSize,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
    },
    pressed: {
      opacity: 0.72,
    },
  });
};
