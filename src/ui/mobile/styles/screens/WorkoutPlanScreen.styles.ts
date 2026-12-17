import { adaptPageStyles } from "../adaptPageStyles";
import { StyleSheet } from "react-native";
import { lightThemeColors, radii, spacing, type } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";

export const createStyles = (colors: ThemeColors) =>
  adaptPageStyles(
    StyleSheet.create({
      summary: {
        color: colors.muted,
        fontSize: type.body,
        lineHeight: 25,
        marginTop: spacing.lg,
      },
      weekRow: {
        gap: spacing.md,
        paddingVertical: spacing.xl,
      },
      weekChip: {
        minWidth: 118,
        minHeight: 48,
        borderRadius: radii.sm,
        borderWidth: 1.2,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: spacing.md,
      },
      weekActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
      },
      weekText: {
        color: colors.muted,
        fontSize: type.body,
        fontWeight: "800",
      },
      weekTextActive: {
        color: "#FFFFFF",
      },
      planStats: {
        flexDirection: "row",
        gap: spacing.md,
      },
      stat: {
        flex: 1,
        minHeight: 112,
        borderRadius: radii.md,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        gap: 4,
      },
      statValue: {
        color: colors.ink,
        fontSize: type.h2,
        fontWeight: "700",
      },
      statLabel: {
        color: colors.muted,
        fontWeight: "800",
      },
      date: {
        color: colors.muted,
        fontSize: type.h3,
        fontWeight: "800",
        marginTop: spacing.xl,
        marginBottom: spacing.md,
      },
      list: {
        gap: spacing.md,
      },
      cta: {
        marginTop: spacing.xl,
      },
    }),
  );

export const styles = createStyles(lightThemeColors);
