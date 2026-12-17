import { Component, type ReactNode } from "react";
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import { useAccessibilityPreferences } from "../hooks/useAccessibilityPreferences";
import { getMobileGlassTokens, isIosLiquidGlassOS } from "../theme/theme";

export type AdaptiveGlassVariant = "regular" | "clear" | "tinted" | "opaque";
export type AdaptiveGlassShape = "capsule" | "rounded" | "circle";

export type AdaptiveGlassSurfaceProps = {
  children?: ReactNode;
  variant?: AdaptiveGlassVariant;
  shape?: AdaptiveGlassShape;
  cornerRadius?: number;
  interactive?: boolean;
  tintColor?: string;
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

type NativeGlassAdapter = {
  kind: "expo-glass-effect" | "expo-ui-swiftui" | "none";
  GlassView?: any;
  GlassContainer?: any;
  Host?: any;
  Shapes?: any;
  glassEffectModifier?: any;
};

let cachedAdapter: NativeGlassAdapter | undefined;

function resolveNativeGlassAdapter(): NativeGlassAdapter {
  if (cachedAdapter) return cachedAdapter;
  if (!isIosLiquidGlassOS()) {
    cachedAdapter = { kind: "none" };
    return cachedAdapter;
  }

  try {
    const dynamicRequire = Function(
      "m",
      "try { return require(m); } catch { return null; }",
    );

    // 1. Prefer expo-glass-effect if installed in the native binary
    const expoGlass = dynamicRequire("expo-glass-effect");
    if (
      expoGlass &&
      expoGlass.GlassView &&
      (typeof expoGlass.isLiquidGlassAvailable !== "function" ||
        expoGlass.isLiquidGlassAvailable())
    ) {
      cachedAdapter = {
        kind: "expo-glass-effect",
        GlassView: expoGlass.GlassView,
        GlassContainer: expoGlass.GlassContainer,
      };
      return cachedAdapter;
    }

    // 2. Fall back to installed @expo/ui/swift-ui Liquid Glass primitives on iOS 26+
    const swiftUI = dynamicRequire("@expo/ui/swift-ui");
    const swiftUIModifiers = dynamicRequire("@expo/ui/swift-ui/modifiers");
    if (
      swiftUI &&
      swiftUI.Host &&
      swiftUI.RoundedRectangle &&
      swiftUI.Capsule &&
      swiftUI.Circle &&
      swiftUIModifiers &&
      typeof swiftUIModifiers.glassEffect === "function"
    ) {
      cachedAdapter = {
        kind: "expo-ui-swiftui",
        Host: swiftUI.Host,
        GlassContainer: swiftUI.GlassEffectContainer,
        Shapes: {
          RoundedRectangle: swiftUI.RoundedRectangle,
          Capsule: swiftUI.Capsule,
          Circle: swiftUI.Circle,
        },
        glassEffectModifier: swiftUIModifiers.glassEffect,
      };
      return cachedAdapter;
    }
  } catch {
    // Gracefully degrade to translucent/opaque fallback
  }

  cachedAdapter = { kind: "none" };
  return cachedAdapter;
}

export function isNativeLiquidGlassSupported(reduceTransparency = false): boolean {
  if (reduceTransparency) return false;
  return resolveNativeGlassAdapter().kind !== "none";
}

class NativeGlassErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function resolveBorderRadius(shape: AdaptiveGlassShape, cornerRadius: number): number {
  if (shape === "capsule" || shape === "circle") return 999;
  return cornerRadius;
}

/**
 * AdaptiveGlassSurface — Production Apple Liquid Glass + Cross-Platform Fallback surface.
 *
 * Placement policy (Apple HIG):
 * - Use ONLY for navigation bars, floating bottom tabs, toolbar buttons, search controls,
 *   segmented/filter pills, contextual menus, compact FABs, and transient overlays.
 * - Use opaque/standard system surfaces (`variant="opaque"` or standard cards) for
 *   statistic cards, forms, workout/diet details, tables, and long lists.
 */
export function AdaptiveGlassSurface({
  children,
  variant = "regular",
  shape = "rounded",
  cornerRadius = 18,
  interactive = false,
  tintColor,
  elevated = false,
  style,
  contentStyle,
  testID,
}: AdaptiveGlassSurfaceProps) {
  const theme = typeof useAppTheme === "function" ? useAppTheme() : null;
  const isDark = theme?.isDark ?? true;
  const { reduceTransparency } = useAccessibilityPreferences();

  const tokens = getMobileGlassTokens(isDark, { reduceTransparency });
  const effectiveRadius = resolveBorderRadius(shape, cornerRadius);
  const useOpaque = variant === "opaque" || reduceTransparency;
  const adapter = useOpaque ? { kind: "none" as const } : resolveNativeGlassAdapter();

  const backgroundColor = useOpaque
    ? variant === "tinted"
      ? tokens.tintedBg
      : tokens.opaqueBg
    : variant === "clear"
      ? tokens.clearBg
      : variant === "tinted"
        ? tokens.tintedBg
        : tokens.regularBg;

  const borderColor =
    variant === "tinted" ? tokens.tintedBorder : tokens.rimBorder;

  const fallbackBackdrop = !useOpaque ? (
    <LinearGradient
      colors={tokens.specularColors as [string, string, string]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={[
        StyleSheet.absoluteFill,
        { borderRadius: effectiveRadius, pointerEvents: "none" },
      ]}
    />
  ) : null;

  const renderNativeGlassBackdrop = () => {
    if (adapter.kind === "expo-glass-effect" && adapter.GlassView) {
      const GlassView = adapter.GlassView;
      return (
        <GlassView
          glassEffectStyle={variant === "clear" ? "clear" : "regular"}
          isInteractive={interactive}
          tintColor={tintColor ?? (variant === "tinted" ? tokens.tintedBg : undefined)}
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: effectiveRadius, pointerEvents: "none" },
          ]}
        />
      );
    }

    if (
      adapter.kind === "expo-ui-swiftui" &&
      adapter.Host &&
      adapter.Shapes &&
      adapter.glassEffectModifier
    ) {
      const Host = adapter.Host;
      const ShapeComp =
        shape === "capsule"
          ? adapter.Shapes.Capsule
          : shape === "circle"
            ? adapter.Shapes.Circle
            : adapter.Shapes.RoundedRectangle;

      const shapeProp =
        shape === "capsule"
          ? "capsule"
          : shape === "circle"
            ? "circle"
            : "roundedRectangle";

      const glassMod = adapter.glassEffectModifier({
        glass: {
          variant: variant === "clear" ? "clear" : "regular",
          interactive,
          tint: tintColor ?? (variant === "tinted" ? tokens.tintedBg : undefined),
        },
        shape: shapeProp,
        ...(shape === "rounded" ? { cornerRadius } : {}),
      });

      return (
        <Host
          style={[StyleSheet.absoluteFill, { pointerEvents: "none" }]}
          colorScheme={isDark ? "dark" : "light"}
        >
          <ShapeComp
            {...(shape === "rounded" ? { cornerRadius } : {})}
            modifiers={[glassMod]}
          />
        </Host>
      );
    }

    return fallbackBackdrop;
  };

  const usesNativeGlass = adapter.kind !== "none";

  return (
    <View
      testID={testID}
      style={[
        styles.outer,
        {
          borderRadius: effectiveRadius,
          borderColor,
          backgroundColor: usesNativeGlass ? "transparent" : backgroundColor,
        },
        elevated && tokens.floatingShadow,
        Platform.OS === "android" && elevated && styles.androidElevated,
        style,
      ]}
    >
      <View
        style={[
          styles.clipLayer,
          { borderRadius: effectiveRadius, pointerEvents: "none" },
        ]}
      >
        {usesNativeGlass ? (
          <NativeGlassErrorBoundary fallback={fallbackBackdrop}>
            {renderNativeGlassBackdrop()}
          </NativeGlassErrorBoundary>
        ) : (
          fallbackBackdrop
        )}
      </View>
      <View style={[styles.content, contentStyle]}>{children}</View>
    </View>
  );
}

/**
 * Groups nearby floating Liquid Glass controls so iOS 26+ renders coordinated glass merging
 * while older iOS & Android render a clean flex container.
 */
export function AdaptiveGlassContainer({
  children,
  spacing = 8,
  style,
}: {
  children: ReactNode;
  spacing?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { reduceTransparency } = useAccessibilityPreferences();
  const adapter = reduceTransparency ? { kind: "none" as const } : resolveNativeGlassAdapter();

  if (adapter.kind === "expo-glass-effect" && adapter.GlassContainer) {
    const GlassContainer = adapter.GlassContainer;
    return (
      <NativeGlassErrorBoundary fallback={<View style={style}>{children}</View>}>
        <GlassContainer spacing={spacing} style={style}>
          {children}
        </GlassContainer>
      </NativeGlassErrorBoundary>
    );
  }

  return <View style={style}>{children}</View>;
}

const styles = StyleSheet.create({
  outer: {
    borderWidth: StyleSheet.hairlineWidth > 0 ? Math.max(1, StyleSheet.hairlineWidth) : 1,
    position: "relative",
  },
  clipLayer: {
    ...(StyleSheet as any).absoluteFillObject,
    overflow: "hidden",
  },
  content: {
    position: "relative",
  },
  androidElevated: {
    elevation: 6,
  },
});
