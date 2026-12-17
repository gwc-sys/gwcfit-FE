import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useEffect, useState } from "react";
import { Keyboard, LayoutChangeEvent, Platform, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../../../theme/AppThemeProvider";
import { controlMetrics, getMobileGlassTokens } from "../theme/theme";
import { triggerHaptic } from "../utils/haptics";
import { AdaptiveGlassSurface } from "./AdaptiveGlassSurface";
import { Pressable } from "./NativePressable";

const PILL_SPRING = { damping: 24, stiffness: 280, mass: 0.8 };

/**
 * Floating Apple iOS 26–inspired Liquid Glass bottom tab bar.
 * Adapts to iOS 26+ native Liquid Glass, older iOS/Android glass fallback,
 * Reduce Transparency, Reduce Motion, Dynamic Type, and keyboard visibility.
 */
export function FloatingGlassTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const { colors, isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { width, fontScale = 1 } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const tokens = getMobileGlassTokens(isDark);
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const [innerWidth, setInnerWidth] = useState(0);

  const tabCount = Math.max(state.routes.length, 1);
  const activeIndex = useSharedValue(state.index);

  useEffect(() => {
    if (reduceMotion) {
      activeIndex.value = state.index;
    } else {
      activeIndex.value = withSpring(state.index, PILL_SPRING);
    }
  }, [activeIndex, reduceMotion, state.index]);

  useEffect(() => {
    const showEvent = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvent = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const subShow = Keyboard?.addListener?.(showEvent, () => setKeyboardVisible(true));
    const subHide = Keyboard?.addListener?.(hideEvent, () => setKeyboardVisible(false));
    return () => {
      subShow?.remove?.();
      subHide?.remove?.();
    };
  }, []);

  const focusedRoute = state.routes[state.index];
  const focusedOptions = focusedRoute ? descriptors[focusedRoute.key]?.options : undefined;

  const compact = width > 0 && width < 360;
  const horizontalInset = compact ? 10 : 14;
  const bottomOffset = Math.max(insets.bottom > 0 ? insets.bottom - 2 : 12, 10);
  const extraFontHeight = Math.ceil(Math.max(0, fontScale - 1) * 20);
  const barMinHeight = 64 + extraFontHeight;
  const pillInset = 5;
  const slotWidth = innerWidth > pillInset * 2 ? (innerWidth - pillInset * 2) / tabCount : 0;

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: activeIndex.value * slotWidth }],
    opacity: slotWidth > 0 ? 1 : 0,
  }));

  if (keyboardVisible && focusedOptions?.tabBarHideOnKeyboard !== false) {
    return null;
  }

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = event.nativeEvent.layout.width;
    if (nextWidth > 0 && Math.abs(nextWidth - innerWidth) > 0.5) {
      setInnerWidth(nextWidth);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: bottomOffset,
          left: horizontalInset,
          right: horizontalInset,
        },
      ]}
    >
      <AdaptiveGlassSurface
        variant="regular"
        shape="capsule"
        interactive
        elevated
        style={styles.glassBar}
        contentStyle={[styles.barContent, { minHeight: barMinHeight }]}
      >
        <View style={styles.tabsRow} onLayout={handleLayout}>
          {slotWidth > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activePill,
                {
                  width: slotWidth,
                  left: pillInset,
                  backgroundColor: tokens.activePillBg,
                  borderColor: tokens.activePillBorder,
                },
                indicatorStyle,
              ]}
            />
          ) : null}

          {state.routes.map((route, index) => {
            const descriptor = descriptors[route.key];
            const options = descriptor?.options ?? {};
            const isFocused = state.index === index;

            const rawLabel =
              typeof options.tabBarLabel === "string"
                ? options.tabBarLabel
                : typeof options.title === "string"
                  ? options.title
                  : route.name;

            const activeColor = options.tabBarActiveTintColor ?? colors.primary;
            const inactiveColor = tokens.textSecondary;
            const tintColor = isFocused ? activeColor : inactiveColor;

            const onPress = () => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                triggerHaptic("selection", { reduceMotion });
                navigation.navigate(route.name, route.params);
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: "tabLongPress",
                target: route.key,
              });
            };

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: isFocused }}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? rawLabel}
                testID={options.tabBarButtonTestID}
                onPress={onPress}
                onLongPress={onLongPress}
                style={({ pressed }) => [
                  styles.tabButton,
                  pressed && !isFocused && styles.tabPressed,
                ]}
              >
                <View style={styles.iconSlot}>
                  {options.tabBarIcon
                    ? options.tabBarIcon({
                        focused: isFocused,
                        color: tintColor,
                        size: 22,
                      })
                    : null}
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.tabLabel,
                    {
                      color: tintColor,
                      fontSize: compact ? 9.5 : 10.5,
                      fontWeight: isFocused ? "700" : "600",
                    },
                  ]}
                >
                  {rawLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </AdaptiveGlassSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    alignItems: "center",
    zIndex: 50,
  },
  glassBar: {
    width: "100%",
    maxWidth: 560,
  },
  barContent: {
    width: "100%",
    justifyContent: "center",
  },
  tabsRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 5,
    paddingVertical: 5,
    position: "relative",
  },
  activePill: {
    position: "absolute",
    top: 5,
    bottom: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  tabButton: {
    flex: 1,
    minHeight: controlMetrics.minimumTouchSize,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 2,
    gap: 2,
    borderRadius: 999,
  },
  tabPressed: {
    opacity: 0.72,
  },
  iconSlot: {
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    letterSpacing: -0.15,
    textAlign: "center",
  },
});
