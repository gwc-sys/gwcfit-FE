import * as SystemUI from "expo-system-ui";
import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import type { ReactNode } from "react";
import { Platform, useColorScheme } from "react-native";

import { useFitnessStore } from "../store/useFitnessStore";
import { useAuthStore } from "../store/useAuthStore";
import { useMyGym } from "../hooks/useOperations";
import { getThemeColors } from "./theme";
import type { AppColorScheme, AppThemeMode } from "./theme";
import { resolveThemeUserKey, subscribeThemeStorageSync } from "./themeStorage";

type AppThemeContextValue = {
  colorScheme: AppColorScheme;
  themeMode: AppThemeMode;
  isDark: boolean;
  colors: ReturnType<typeof getThemeColors>;
  statusBarStyle: "light" | "dark";
  setColorScheme: (colorScheme: AppColorScheme) => void;
  setThemeMode: (mode: AppThemeMode) => void;
  toggleColorScheme: () => void;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

type AppThemeProviderProps = {
  children: ReactNode;
};

export function AppThemeProvider({ children }: AppThemeProviderProps) {
  const user = useAuthStore(state => state.user);
  const gym = useMyGym(Boolean(user?.gym_id));
  useEffect(() => {
    if (user && gym.data?.id === user.gym_id && gym.data.name !== user.gym_name) {
      useAuthStore.setState({ user: { ...user, gym_name: gym.data.name } });
    }
  }, [gym.data, user]);
  const deviceColorScheme = useColorScheme();
  const themeMode = useFitnessStore((state) => state.themeMode);
  const setThemeMode = useFitnessStore((state) => state.setThemeMode);
  const setDarkMode = useFitnessStore((state) => state.setDarkMode);
  const hydrateThemeForUser = useFitnessStore((state) => state.hydrateThemeForUser);
  const applyExternalThemeMode = useFitnessStore((state) => state.applyExternalThemeMode);
  const themeUserKey = resolveThemeUserKey(user);
  const systemColorScheme: AppColorScheme = deviceColorScheme === "dark" ? "dark" : "light";
  const colorScheme: AppColorScheme = themeMode === "system" ? systemColorScheme : themeMode;
  const themeColors = getThemeColors(colorScheme);
  const isDark = colorScheme === "dark";
  const statusBarStyle: AppThemeContextValue["statusBarStyle"] = isDark ? "light" : "dark";

  useEffect(() => {
    hydrateThemeForUser(themeUserKey);
  }, [hydrateThemeForUser, themeUserKey]);

  useEffect(() => {
    return subscribeThemeStorageSync(themeUserKey, applyExternalThemeMode);
  }, [themeUserKey, applyExternalThemeMode]);

  const setColorScheme = useCallback(
    (nextColorScheme: AppColorScheme) => {
      setDarkMode(nextColorScheme === "dark");
    },
    [setDarkMode]
  );

  const toggleColorScheme = useCallback(() => {
    setColorScheme(isDark ? "light" : "dark");
  }, [isDark, setColorScheme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(themeColors.background);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const root = document.documentElement;
      root.setAttribute("data-theme", colorScheme);
      root.style.colorScheme = colorScheme;
      root.style.backgroundColor = themeColors.background;
      root.style.setProperty("--pf-bg", themeColors.background);
      root.style.setProperty("--pf-surface", themeColors.surface);
      root.style.setProperty("--pf-surface-elevated", themeColors.surfaceElevated);
      root.style.setProperty("--pf-ink", themeColors.ink);
      root.style.setProperty("--pf-text-secondary", themeColors.textSecondary);
      root.style.setProperty("--pf-border", themeColors.border);
      root.style.setProperty("--pf-accent", themeColors.primary);
      root.style.setProperty("--pf-link", themeColors.link);
      root.style.setProperty("--pf-success", themeColors.success);
      root.style.setProperty("--pf-danger", themeColors.danger);
      document.body.style.backgroundColor = themeColors.background;
      document.body.style.color = themeColors.ink;

      const styleId = "pulsefit-universal-theme";
      let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
      if (!styleEl && document.head) {
        styleEl = document.createElement("style");
        styleEl.id = styleId;
        document.head.appendChild(styleEl);
      }
      if (styleEl) {
        const scrollThumb = isDark ? "rgba(255,255,255,0.22)" : "rgba(0,0,0,0.22)";
        const scrollTrack = themeColors.background;
        styleEl.textContent = `
          html[data-theme="${colorScheme}"],
          html[data-theme="${colorScheme}"] body,
          html[data-theme="${colorScheme}"] #root {
            background-color: ${themeColors.background};
            color: ${themeColors.ink};
            color-scheme: ${colorScheme};
          }
          html[data-theme="${colorScheme}"] input,
          html[data-theme="${colorScheme}"] textarea,
          html[data-theme="${colorScheme}"] select,
          html[data-theme="${colorScheme}"] option {
            color-scheme: ${colorScheme};
          }
          html[data-theme="${colorScheme}"] ::-webkit-scrollbar-track {
            background: ${scrollTrack};
          }
          html[data-theme="${colorScheme}"] ::-webkit-scrollbar-thumb {
            background: ${scrollThumb};
            border-radius: 999px;
          }
        `;
      }
    }
  }, [themeColors, colorScheme, isDark]);

  const value = useMemo(
    () => ({
      colorScheme,
      themeMode,
      isDark,
      colors: themeColors,
      statusBarStyle,
      setColorScheme,
      setThemeMode,
      toggleColorScheme
    }),
    [colorScheme, themeMode, isDark, themeColors, statusBarStyle, setColorScheme, setThemeMode, toggleColorScheme]
  );

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const value = useContext(AppThemeContext);

  if (!value) {
    throw new Error("useAppTheme must be used within AppThemeProvider");
  }

  return value;
}

/** Override presentation colors for a subtree while retaining theme controls. */
export function AppThemeColorScope({ children, colors }: {
  children: ReactNode;
  colors: AppThemeContextValue["colors"];
}) {
  const theme = useAppTheme();
  const value = useMemo(() => ({ ...theme, colors }), [theme, colors]);
  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>;
}
