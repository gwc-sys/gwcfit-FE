import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { useMemo, useState } from "react";
import type { TextInputProps } from "react-native";
import { Platform, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useAppTheme } from "../../../theme/AppThemeProvider";
import { getResponsiveFontSize, radius, spacing, typography } from "../theme/theme";
import type { ThemeColors } from "../theme/theme";

type FormTextFieldProps = TextInputProps & {
  label: string;
  error?: string;
  helper?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  right?: ReactNode;
  required?: boolean;
};

export function FormTextField({
  label,
  error,
  helper,
  leftIcon,
  right,
  required,
  multiline,
  style,
  onFocus,
  onBlur,
  ...inputProps
}: FormTextFieldProps) {
  const { colors, isDark } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const compact = width < 390;
  const inputHeight = compact ? 46 : 48;
  const inputPadding = compact ? 12 : 14;
  const inputFontSize = getResponsiveFontSize(width, 15, 14, 15);
  const webRingStyle = useMemo(() => {
    if (Platform.OS !== "web") return null;
    if (error) {
      return { boxShadow: "inset 0 0 0 1.5px #FF3B30, 0 0 0 3px rgba(255, 59, 48, 0.16)" } as any;
    }
    if (focused) {
      return { boxShadow: "inset 0 0 0 1.5px #E91E63, 0 0 0 3px rgba(233, 30, 99, 0.16)" } as any;
    }
    return {
      boxShadow: isDark
        ? "inset 0 0 0 1px rgba(255, 255, 255, 0.16)"
        : "inset 0 0 0 1px rgba(0, 0, 0, 0.14)",
    } as any;
  }, [error, focused, isDark]);

  return (
    <View style={styles.wrap}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>
          {label}
        </Text>
        {required ? (
          <Text maxFontSizeMultiplier={1.1} numberOfLines={1} style={styles.required}>
            Required
          </Text>
        ) : null}
      </View>
      <View
        style={[
          styles.inputWrap,
          { minHeight: inputHeight, paddingHorizontal: inputPadding },
          webRingStyle,
          focused && { borderColor: colors.primary },
          multiline && styles.multilineWrap,
          error && styles.inputError,
        ]}
      >
        {leftIcon ? <Ionicons name={leftIcon} size={18} color={focused ? colors.primary : colors.placeholder} /> : null}
        <TextInput
          accessibilityLabel={inputProps.accessibilityLabel ?? label}
          accessibilityHint={inputProps.accessibilityHint ?? error ?? helper}
          multiline={multiline}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.primary}
          style={[
            styles.input,
            { fontSize: inputFontSize },
            Platform.OS === "web" ? ({ outlineStyle: "none" } as any) : null,
            multiline && styles.multilineInput,
            style,
          ]}
          {...inputProps}
          onFocus={(event) => { setFocused(true); onFocus?.(event); }}
          onBlur={(event) => { setFocused(false); onBlur?.(event); }}
        />
        {right}
      </View>
      {error ? (
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </Text>
      ) : helper ? (
        <Text style={styles.helper}>
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
  wrap: {
    gap: 6,
    width: "100%",
    minWidth: 0,
    alignSelf: "stretch"
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm
  },
  label: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "600",
    color: colors.ink
  },
  required: {
    fontSize: 11.5,
    lineHeight: 16,
    fontWeight: "600",
    color: colors.primary
  },
  inputWrap: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: isDark ? "rgba(255, 255, 255, 0.05)" : colors.background,
    paddingHorizontal: 14
  },
  multilineWrap: {
    minHeight: 104,
    alignItems: "flex-start",
    paddingTop: spacing.md
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    includeFontPadding: false,
    paddingVertical: 0,
    color: colors.ink,
    ...typography.body
  },
  multilineInput: {
    minHeight: 88,
    paddingTop: 0,
    textAlignVertical: "top"
  },
  inputError: {
    borderColor: colors.danger,
    borderWidth: 1.5,
    backgroundColor: colors.dangerSoft
  },
  helper: {
    ...typography.small,
    color: colors.muted
  },
  error: {
    ...typography.small,
    fontWeight: "500",
    color: colors.danger
  }
  });
