import { adaptPageStyles } from "../adaptPageStyles";
import { StyleSheet } from "react-native";
import { lightThemeColors, radii, spacing, type } from "../../theme/theme";
import type { ThemeColors } from "../../theme/theme";

export const createStyles = (colors: ThemeColors) =>
  adaptPageStyles(
    StyleSheet.create({
      heroCard: {
        marginTop: spacing.md,
        padding: spacing.lg,
        borderRadius: radii.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        gap: spacing.md,
      },
      heroIcon: {
        width: 58,
        height: 58,
        borderRadius: radii.pill,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.primary,
      },
      heroTitle: {
        color: colors.ink,
        fontSize: type.h2,
        fontWeight: "700",
      },
      heroBody: {
        color: colors.muted,
        fontSize: type.body,
        lineHeight: 25,
      },
      label: {
        color: colors.ink,
        fontSize: type.h3,
        fontWeight: "700",
        marginTop: spacing.xl,
        marginBottom: spacing.md,
      },
      chipGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        gap: spacing.sm,
      },
      choice: {
        minHeight: 56,
        borderWidth: 1.2,
        borderColor: colors.border,
        borderRadius: radii.md,
        paddingHorizontal: 14,
        alignItems: "center",
        flexDirection: "row",
        gap: 8,
        backgroundColor: colors.surface,
      },
      choiceActive: {
        borderColor: colors.primary,
        backgroundColor: colors.primarySoft,
      },
      choiceText: {
        color: colors.muted,
        fontSize: type.body,
        fontWeight: "800",
      },
      choiceTextActive: {
        color: colors.ink,
      },
      dualRow: {
        flexDirection: "row",
        gap: spacing.md,
      },
      numberCard: {
        flex: 1,
        minHeight: 82,
        borderRadius: radii.md,
        borderWidth: 1.2,
        borderColor: colors.border,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: colors.surface,
        gap: 4,
      },
      numberCardActive: {
        borderColor: colors.primary,
        backgroundColor: colors.primarySoft,
      },
      number: {
        color: colors.ink,
        fontSize: type.h2,
        fontWeight: "700",
      },
      numberActive: {
        color: colors.primary,
      },
      numberLabel: {
        color: colors.muted,
        fontWeight: "800",
      },
      equipment: {
        minHeight: 52,
        borderRadius: radii.pill,
        borderWidth: 1.2,
        borderColor: colors.border,
        paddingHorizontal: 14,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: colors.surface,
      },
      cta: {
        marginTop: spacing.xl,
      },
    }),
  );

export const styles = createStyles(lightThemeColors);
