import { useMemo } from "react";
import type { ReactNode } from "react";
import { AppThemeColorScope, useAppTheme } from "../../../theme/AppThemeProvider";
import type { AppColorScheme, ThemeColors } from "../theme/theme";

/** The mobile nutrition palette, scoped to the web plan editor. */
export function nutritionColors(base: ThemeColors, scheme: AppColorScheme): ThemeColors & { dangerButton: string } {
  return {
    ...base,
    dangerButton: base.danger,
    primaryButton: base.primary,
    accent: base.primary,
    success: base.success,
    background: scheme === "dark" ? base.background : base.background,
    surface: base.surface,
    card: base.card,
  };
}

export function NutritionAppearance({ children }: { children: (colors: ThemeColors) => ReactNode }) {
  const { colors: base, colorScheme } = useAppTheme();
  const colors = useMemo(() => nutritionColors(base, colorScheme), [base, colorScheme]);
  return <AppThemeColorScope colors={colors as any}>{children(colors as any)}</AppThemeColorScope>;
}
