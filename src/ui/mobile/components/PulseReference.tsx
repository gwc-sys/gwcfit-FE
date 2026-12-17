import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import Svg, { Defs, LinearGradient as SvgGradient, Path, Stop } from "react-native-svg";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import { initials } from "../../../utils/formatters";
import { pulseAccents, pulseEffects } from "../theme/referenceTokens";
import type { ThemeColors } from "../theme/theme";
import { controlMetrics, getMobileGlassTokens } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

export const pulseStyles = (c: ThemeColors, isDark = c.background === "#000000") => {
  const glass = getMobileGlassTokens(isDark);
  return StyleSheet.create({
    screen: { gap: 16 },
    heading: {
      color: c.ink,
      fontSize: 30,
      lineHeight: 36,
      fontWeight: "700",
      letterSpacing: -0.7,
    },
    row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 68 },
    copy: { flex: 1, minWidth: 0, gap: 4 },
    name: { color: c.ink, fontSize: 15, fontWeight: "600" },
    meta: { color: glass.textSecondary, fontSize: 13, lineHeight: 18 },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: c.primarySoft,
    },
    initials: { color: c.primary, fontSize: 14, fontWeight: "700" },
    card: {
      backgroundColor: c.card,
      borderRadius: 18,
      padding: 16,
      gap: 8,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: glass.hairline,
    },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    stat: { flexGrow: 1, flexBasis: "45%", minWidth: 0, alignSelf: "stretch" },
    value: {
      color: c.ink,
      fontSize: 26,
      fontWeight: "700",
      letterSpacing: -0.5,
      fontVariant: ["tabular-nums"],
    },
    chips: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
    chip: {
      minHeight: controlMetrics.minimumTouchSize,
      paddingHorizontal: 14,
      justifyContent: "center",
      borderRadius: 999,
      backgroundColor: glass.trackBg,
    },
    selected: { backgroundColor: c.primaryButton },
    chipText: { color: glass.textSecondary, fontSize: 13, fontWeight: "600" },
    selectedText: { color: c.white, fontWeight: "700" },
    separator: { height: StyleSheet.hairlineWidth, backgroundColor: glass.hairline },
    setting: {
      minHeight: 54,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
    },
    iconButton: {
      minWidth: controlMetrics.minimumTouchSize,
      minHeight: controlMetrics.minimumTouchSize,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 999,
      backgroundColor: glass.regularBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: glass.rimBorder,
    },
    trend: { fontSize: 12, fontWeight: "600", lineHeight: 18 },
  });
};

export function PulseChips<T extends string>({
  options,
  value,
  onChange,
  segmented = false,
}: {
  options: readonly T[];
  value: T;
  onChange: (value: T) => void;
  segmented?: boolean;
}) {
  const { colors, isDark } = useAppTheme();
  const reduceMotion = useReducedMotion();
  const s = pulseStyles(colors, isDark);
  const glass = getMobileGlassTokens(isDark);

  if (segmented) {
    return (
      <AdaptiveGlassSurface
        variant="regular"
        shape="rounded"
        cornerRadius={16}
        interactive
        contentStyle={{ flexDirection: "row", padding: 4, gap: 4, flexWrap: "wrap" }}
      >
        {options.map((option) => {
          const selected = value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) triggerHaptic("selection", { reduceMotion });
                onChange(option);
              }}
              style={({ pressed }) => [
                {
                  minHeight: controlMetrics.minimumTouchSize,
                  flex: 1,
                  flexGrow: 1,
                  borderRadius: 12,
                  paddingHorizontal: 8,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: selected ? colors.primaryButton : "transparent",
                },
                pressed && !selected && { opacity: 0.72 },
              ]}
            >
              <Text style={[s.chipText, selected && s.selectedText]}>{option}</Text>
            </Pressable>
          );
        })}
      </AdaptiveGlassSurface>
    );
  }

  return (
    <View style={[s.chips, { alignItems: "center" }]}>
      {options.map((option) => {
        const selected = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) triggerHaptic("selection", { reduceMotion });
              onChange(option);
            }}
            style={({ pressed }) => [
              {
                minHeight: controlMetrics.minimumTouchSize,
                justifyContent: "center",
                borderRadius: 999,
                paddingHorizontal: 14,
                backgroundColor: selected ? colors.primaryButton : glass.regularBg,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: selected ? colors.primaryButton : glass.rimBorder,
                opacity: pressed ? 0.75 : 1,
              },
            ]}
          >
            <Text style={[s.chipText, selected && s.selectedText]}>{option}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PulseTrend({ change, primary = false }: { change: number | null; primary?: boolean }) {
  const { colors, isDark } = useAppTheme();
  if (change === null) return null;
  const color = primary ? colors.white : change < 0 ? colors.danger : colors.success;
  return (
    <View
      accessible
      accessibilityLabel={`${change < 0 ? "Down" : "Up"} ${Math.abs(change).toFixed(1)} percent compared with the previous period`}
      style={{ flexDirection: "row", alignItems: "center", gap: 3 }}
    >
      <Ionicons name={change < 0 ? "arrow-down" : "arrow-up"} size={12} color={color} />
      <Text style={[pulseStyles(colors, isDark).trend, { color }]}>
        {Math.abs(change).toLocaleString(undefined, { maximumFractionDigits: 1 })}%
      </Text>
    </View>
  );
}

export function PulseAvatar({ name, uri, size = 40 }: { name: string; uri?: string | null; size?: number }) {
  const { colors, isDark } = useAppTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const s = pulseStyles(colors, isDark);
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, overflow: "hidden" }]}>
      {uri && uri !== failedUri ? (
        <Image accessibilityLabel={name} source={{ uri }} onError={() => setFailedUri(uri)} style={{ width: size, height: size }} />
      ) : (
        <Text style={[s.initials, { fontSize: size * 0.34 }]}>{initials(name)}</Text>
      )}
    </View>
  );
}

export function PulseStat({
  label,
  value,
  primary = false,
  change,
  onPress,
}: {
  label: string;
  value: string;
  primary?: boolean;
  change?: number | null;
  onPress?: () => void;
}) {
  const { colors, isDark } = useAppTheme();
  const s = pulseStyles(colors, isDark);
  const content = (
    <>
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={[s.meta, primary && { color: "rgba(255,255,255,0.86)" }]}>{label}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <Text style={[s.value, primary && { color: colors.white, fontSize: 32 }]}>{value}</Text>
          {change !== undefined && <PulseTrend change={change} primary={primary} />}
        </View>
      </View>
      {primary && (
        <View style={{ backgroundColor: pulseEffects.heroIcon, padding: 12, borderRadius: 28 }}>
          <Ionicons name="people" size={28} color={colors.white} />
        </View>
      )}
    </>
  );
  return (
    <Pressable
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onPress={onPress}
      style={({ pressed }) => [
        s.stat,
        primary && { flexBasis: "100%" },
        pressed && onPress && { opacity: 0.78 },
      ]}
    >
      <View
        style={[
          s.card,
          primary
            ? {
                minHeight: 104,
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: colors.primaryButton,
                borderColor: colors.primaryButton,
              }
            : { minHeight: 92 },
        ]}
      >
        {content}
      </View>
    </Pressable>
  );
}

export function PulseLine({ values }: { values: number[] }) {
  const { colors, isDark } = useAppTheme();
  const glass = getMobileGlassTokens(isDark);
  if (!values.length) return <Text style={{ color: glass.textSecondary }}>No revenue activity yet.</Text>;
  const max = Math.max(...values, 1);
  const path = values
    .map((value, i) => `${i ? "L" : "M"} ${8 + (i * 284) / Math.max(values.length - 1, 1)} ${94 - (value / max) * 78}`)
    .join(" ");
  return (
    <Svg accessibilityLabel={`Revenue trend. ${values.map((value) => value / 100).join(", ")}`} width="100%" height={100} viewBox="0 0 300 100">
      <Defs>
        <SvgGradient id="pulseRevenueFill" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={pulseAccents.blue} stopOpacity={0.18} />
          <Stop offset="1" stopColor={pulseAccents.blue} stopOpacity={0} />
        </SvgGradient>
      </Defs>
      <Path d={`${path} L 292 100 L 8 100 Z`} fill="url(#pulseRevenueFill)" />
      <Path d={path} fill="none" stroke={pulseAccents.blue} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
