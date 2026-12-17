import * as React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Line, Path, Rect } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

import type { GenderExerciseGroup } from "../data/genderExerciseLibrary";
import type { WorkoutGender } from "../types/fitness";
import { inferWorkoutVisualCategory, normalizeWorkoutGender } from "../utils/genderWorkoutMedia";

type Props = {
  gender?: string | null;
  category?: string | null;
  exerciseName?: string | null;
  size?: number;
  dark?: boolean;
};

/**
 * Athletic gender-specific Male / Female workout vector illustration (SVG).
 * Used as a clean gender-tailored workout visual fallback and emblem whenever
 * an exercise has no bundled GIF or while rendering custom trainer exercises.
 * Strictly adheres to PulseFit's 8-color mobile palette.
 */
export function GenderWorkoutIllustration({
  gender,
  category,
  exerciseName,
  size = 48,
  dark = false,
}: Props): React.JSX.Element {
  const resolvedGender: WorkoutGender = normalizeWorkoutGender(gender);
  const isFemale = resolvedGender === "Female";
  const resolvedCategory: GenderExerciseGroup = inferWorkoutVisualCategory({
    category,
    name: exerciseName,
  });

  const accent = isFemale ? "#E91E63" : "#007AFF";
  const secondary = isFemale ? "#007AFF" : "#34C759";
  const surfaceBg = isFemale
    ? dark
      ? "rgba(233, 30, 99, 0.18)"
      : "rgba(233, 30, 99, 0.10)"
    : dark
      ? "rgba(0, 122, 255, 0.18)"
      : "rgba(0, 122, 255, 0.10)";
  const borderColor = isFemale
    ? "rgba(233, 30, 99, 0.30)"
    : "rgba(0, 122, 255, 0.30)";
  const inkColor = dark ? "#FFFFFF" : "#1C1C1E";

  const hasFullSvgPrimitives =
    typeof Svg === "function" &&
    typeof Circle === "function" &&
    typeof Path === "function" &&
    typeof Line === "function" &&
    typeof Rect === "function";

  const borderRadius = Math.max(10, Math.round(size * 0.24));

  if (!hasFullSvgPrimitives) {
    return (
      <View
        accessible
        accessibilityLabel={`${resolvedGender} ${resolvedCategory} workout illustration`}
        testID={`gender-workout-svg-${resolvedGender.toLowerCase()}`}
        style={[
          styles.container,
          { width: size, height: size, borderRadius, backgroundColor: surfaceBg, borderColor },
        ]}
      >
        <Ionicons
          name={isFemale ? "woman-outline" : "man-outline"}
          size={Math.round(size * 0.54)}
          color={accent}
        />
      </View>
    );
  }

  const isCardio = resolvedCategory === "Cardio";
  const isCoreOrMobility = resolvedCategory === "Core" || resolvedCategory === "Mobility & Recovery";
  const isLegs = resolvedCategory === "Legs & Glutes";

  return (
    <View
      accessible
      accessibilityLabel={`${resolvedGender} ${resolvedCategory} workout illustration`}
      testID={`gender-workout-svg-${resolvedGender.toLowerCase()}`}
      style={[
        styles.container,
        { width: size, height: size, borderRadius, backgroundColor: surfaceBg, borderColor },
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 64 64">
        {/* Subtle floor shadow */}
        <Rect
          x="14"
          y="54"
          width="36"
          height="3"
          rx="1.5"
          fill={dark ? "rgba(255, 255, 255, 0.14)" : "rgba(28, 28, 30, 0.10)"}
        />

        {isCoreOrMobility ? (
          <>
            {/* Athletic Plank / Core Mat Pose */}
            <Rect x="8" y="48" width="48" height="3.5" rx="1.75" fill={accent} opacity={0.35} />
            {/* Head */}
            <Circle cx="49" cy="31" r="5" fill={accent} />
            {isFemale ? (
              /* Female ponytail flowing back */
              <Path
                d="M45 28 C41 24, 37 25, 35 28"
                stroke={accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              /* Male athletic cap/hairline accent */
              <Path
                d="M46 27 L52 27"
                stroke={inkColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            )}
            {/* Torso & Legs in Plank */}
            <Line x1="45" y1="35" x2="27" y2="39" stroke={inkColor} strokeWidth={isFemale ? "4.6" : "5.8"} strokeLinecap="round" />
            <Line x1="27" y1="39" x2="12" y2="46" stroke={accent} strokeWidth="4.2" strokeLinecap="round" />
            {/* Supporting Forearm */}
            <Line x1="43" y1="36" x2="43" y2="47" stroke={inkColor} strokeWidth="3.8" strokeLinecap="round" />
            <Line x1="43" y1="47" x2="50" y2="47" stroke={secondary} strokeWidth="3.4" strokeLinecap="round" />
          </>
        ) : isCardio ? (
          <>
            {/* Dynamic Running / Cardio Pose */}
            <Line x1="8" y1="22" x2="18" y2="22" stroke={secondary} strokeWidth="2.2" strokeLinecap="round" />
            <Line x1="6" y1="30" x2="15" y2="30" stroke={accent} strokeWidth="2.2" strokeLinecap="round" opacity={0.7} />
            {/* Head */}
            <Circle cx="38" cy="14" r="5.2" fill={accent} />
            {isFemale ? (
              <Path
                d="M33 12 C28 10, 25 13, 23 16"
                stroke={accent}
                strokeWidth="3.4"
                strokeLinecap="round"
                fill="none"
              />
            ) : null}
            {/* Torso */}
            <Path
              d={isFemale ? "M35 21 L31 35 L38 35 L40 21 Z" : "M32 20 L31 35 L39 35 L42 20 Z"}
              fill={accent}
            />
            {/* Pumping Arms */}
            <Path d="M35 23 L25 28 L29 33" stroke={inkColor} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M40 23 L48 26 L51 20" stroke={inkColor} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Striding Legs */}
            <Path d="M33 35 L25 44 L17 49" stroke={inkColor} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M37 35 L45 42 L42 52" stroke={inkColor} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        ) : isLegs ? (
          <>
            {/* Barbell Squat Pose */}
            <Line x1="10" y1="23" x2="54" y2="23" stroke={inkColor} strokeWidth="2.8" strokeLinecap="round" />
            <Rect x="9" y="17" width="4.5" height="12" rx="2" fill={accent} />
            <Rect x="50.5" y="17" width="4.5" height="12" rx="2" fill={accent} />
            {/* Head */}
            <Circle cx="32" cy="14" r="5" fill={accent} />
            {isFemale ? (
              <Path
                d="M36.5 12 C41 10, 44 13, 45 17"
                stroke={accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : null}
            {/* Torso */}
            <Path
              d={isFemale ? "M27 23 L29 37 L35 37 L37 23 Z" : "M24 22 L28 37 L36 37 L40 22 Z"}
              fill={accent}
            />
            {/* Squatting Legs */}
            <Path d="M29 37 L21 43 L23 53" stroke={inkColor} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M35 37 L43 43 L41 53" stroke={inkColor} strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </>
        ) : (
          <>
            {/* Strength Overhead Press / Dumbbell Pose */}
            {/* Left & Right Dumbbells */}
            <Rect x="10" y="11" width="9" height="4.2" rx="2" fill={secondary} />
            <Rect x="45" y="11" width="9" height="4.2" rx="2" fill={secondary} />
            {/* Raised Arms */}
            <Path d="M25 26 L15 21 L14.5 15" stroke={inkColor} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <Path d="M39 26 L49 21 L49.5 15" stroke={inkColor} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            {/* Head */}
            <Circle cx="32" cy="17" r="5.2" fill={accent} />
            {isFemale ? (
              /* Female athletic ponytail */
              <Path
                d="M36.8 14.5 C41.5 13, 43.5 16.5, 42.5 21"
                stroke={accent}
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              /* Male athletic brow/crown */
              <Path
                d="M28 13 C30 11.2, 34 11.2, 36 13"
                stroke={inkColor}
                strokeWidth="2.2"
                strokeLinecap="round"
                fill="none"
              />
            )}
            {/* Distinct Male (broad V-taper) vs Female (athletic hourglass) Torso */}
            <Path
              d={
                isFemale
                  ? "M26.5 25 L29 33 L26 40 L38 40 L35 33 L37.5 25 Z"
                  : "M23.5 24.5 L27.5 40 L36.5 40 L40.5 24.5 Z"
              }
              fill={accent}
            />
            {/* Athletic Stance Legs */}
            <Line x1="29" y1="40" x2="26" y2="53" stroke={inkColor} strokeWidth="4.2" strokeLinecap="round" />
            <Line x1="35" y1="40" x2="38" y2="53" stroke={inkColor} strokeWidth="4.2" strokeLinecap="round" />
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    overflow: "hidden",
  },
});
