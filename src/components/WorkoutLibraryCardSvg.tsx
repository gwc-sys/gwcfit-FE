import * as React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, G, Line, Path, Polyline, Rect } from "react-native-svg";

export type WorkoutLibrarySvgKey =
  | "chest"
  | "back"
  | "legs"
  | "shoulders"
  | "arms"
  | "core"
  | "cardio"
  | "full_body"
  | "push"
  | "pull"
  | "upper_body"
  | "lower_body";

type Props = {
  workoutKey?: string | null;
  category?: string | null;
  title?: string | null;
  dark?: boolean;
};

export function resolveWorkoutLibrarySvgKey(params: {
  workoutKey?: string | null;
  category?: string | null;
  title?: string | null;
}): WorkoutLibrarySvgKey {
  const key = (params.workoutKey || "").trim().toLowerCase();
  const known: WorkoutLibrarySvgKey[] = [
    "chest",
    "back",
    "legs",
    "shoulders",
    "arms",
    "core",
    "cardio",
    "full_body",
    "push",
    "pull",
    "upper_body",
    "lower_body",
  ];
  if ((known as string[]).includes(key)) {
    return key as WorkoutLibrarySvgKey;
  }

  const text = `${key} ${params.title || ""} ${params.category || ""}`.toLowerCase();
  if (text.includes("push")) return "push";
  if (text.includes("pull")) return "pull";
  if (text.includes("upper")) return "upper_body";
  if (text.includes("lower")) return "lower_body";
  if (text.includes("full body") || text.includes("full_body") || text.includes("foundation")) return "full_body";
  if (text.includes("cardio") || text.includes("conditioning") || text.includes("hiit")) return "cardio";
  if (text.includes("core") || text.includes("abs")) return "core";
  if (text.includes("arm") || text.includes("bicep") || text.includes("tricep")) return "arms";
  if (text.includes("shoulder") || text.includes("deltoid")) return "shoulders";
  if (text.includes("leg") || text.includes("glute") || text.includes("squat")) return "legs";
  if (text.includes("back") || text.includes("lat")) return "back";
  return "chest";
}

function accentForWorkout(resolved: WorkoutLibrarySvgKey): string {
  switch (resolved) {
    case "chest":
    case "push":
    case "arms":
    case "upper_body":
      return "#E91E63";
    case "back":
    case "pull":
    case "shoulders":
    case "core":
      return "#007AFF";
    case "legs":
    case "lower_body":
    case "full_body":
      return "#34C759";
    case "cardio":
      return "#FF3B30";
  }
}

/**
 * Subtle workout-specific vector SVG backdrop for Workout Library cards only.
 * Strictly adheres to PulseFit's 8-color palette and degrades gracefully in test mocks.
 */
export function WorkoutLibraryCardSvg({
  workoutKey,
  category,
  title,
  dark = false,
}: Props): React.JSX.Element | null {
  const resolved = resolveWorkoutLibrarySvgKey({ workoutKey, category, title });
  const accent = accentForWorkout(resolved);
  const haloOpacity = dark ? 0.14 : 0.08;
  const strokeOpacity = dark ? 0.24 : 0.16;
  const fillOpacity = dark ? 0.12 : 0.08;

  const hasPrimitives =
    typeof Svg === "function" &&
    typeof Path === "function" &&
    typeof Circle === "function" &&
    typeof Line === "function" &&
    typeof Rect === "function";

  if (!hasPrimitives) {
    return (
      <View
        pointerEvents="none"
        testID={`workout-library-bg-${resolved}`}
        style={styles.backdrop}
      />
    );
  }

  const renderArtwork = () => {
    switch (resolved) {
      case "chest":
        // Bench press rack + loaded Olympic barbell + chest press silhouette
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Barbell shaft */}
            <Line x1="22" y1="54" x2="158" y2="54" strokeWidth={3.5} />
            {/* Left plates */}
            <Rect x="28" y="34" width="10" height="40" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="41" y="40" width="8" height="28" rx="3" fill={accent} fillOpacity={fillOpacity} />
            {/* Right plates */}
            <Rect x="142" y="34" width="10" height="40" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="131" y="40" width="8" height="28" rx="3" fill={accent} fillOpacity={fillOpacity} />
            {/* Athlete arms pressing upward */}
            <Path d="M68 54 L68 82 L82 94" />
            <Path d="M112 54 L112 82 L98 94" />
            {/* Flat bench */}
            <Rect x="54" y="96" width="72" height="10" rx="5" fill={accent} fillOpacity={fillOpacity} />
            <Line x1="66" y1="106" x2="60" y2="128" />
            <Line x1="114" y1="106" x2="120" y2="128" />
            <Line x1="52" y1="128" x2="128" y2="128" />
          </G>
        );

      case "back":
        // Lat pulldown pulley + wide angled bar + downward pull arrows + V-taper torso
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Top pulley frame & cable */}
            <Line x1="50" y1="22" x2="130" y2="22" />
            <Circle cx="90" cy="28" r="6" fill={accent} fillOpacity={fillOpacity} />
            <Line x1="90" y1="34" x2="90" y2="50" strokeDasharray="4 4" />
            {/* Wide lat bar */}
            <Path d="M40 60 L54 50 L126 50 L140 60" strokeWidth={3.5} />
            {/* V-taper athletic back outline */}
            <Circle cx="90" cy="70" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M62 84 Q90 78 118 84 L106 122 L74 122 Z" fill={accent} fillOpacity={fillOpacity} />
            {/* Downward pull chevrons */}
            <Path d="M52 72 L52 88 M46 82 L52 88 L58 82" strokeWidth={2.4} />
            <Path d="M128 72 L128 88 M122 82 L128 88 L134 82" strokeWidth={2.4} />
          </G>
        );

      case "legs":
        // Barbell back squat silhouette + heavy plates + ground power line
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Squat barbell across shoulders */}
            <Line x1="28" y1="48" x2="152" y2="48" strokeWidth={3.5} />
            <Rect x="32" y="34" width="10" height="28" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="138" y="34" width="10" height="28" rx="4" fill={accent} fillOpacity={fillOpacity} />
            {/* Head */}
            <Circle cx="90" cy="34" r="9" fill={accent} fillOpacity={fillOpacity} />
            {/* Torso & squatting legs */}
            <Path d="M90 48 L90 78" strokeWidth={4} />
            <Path d="M90 78 L66 94 L72 126" strokeWidth={3.5} />
            <Path d="M90 78 L114 94 L108 126" strokeWidth={3.5} />
            {/* Feet & platform */}
            <Line x1="64" y1="126" x2="78" y2="126" />
            <Line x1="102" y1="126" x2="116" y2="126" />
            <Line x1="42" y1="134" x2="138" y2="134" strokeWidth={2} />
          </G>
        );

      case "shoulders":
        // Overhead dumbbell shoulder press + upward power arcs
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Left overhead dumbbell */}
            <Line x1="44" y1="36" x2="70" y2="36" strokeWidth={3.2} />
            <Rect x="40" y="28" width="7" height="16" rx="3" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="67" y="28" width="7" height="16" rx="3" fill={accent} fillOpacity={fillOpacity} />
            {/* Right overhead dumbbell */}
            <Line x1="110" y1="36" x2="136" y2="36" strokeWidth={3.2} />
            <Rect x="106" y="28" width="7" height="16" rx="3" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="133" y="28" width="7" height="16" rx="3" fill={accent} fillOpacity={fillOpacity} />
            {/* Athlete pressing */}
            <Circle cx="90" cy="58" r="9" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M57 44 L57 74 L74 80 L106 80 L123 74 L123 44" />
            <Path d="M74 80 L78 124 L102 124 L106 80" fill={accent} fillOpacity={fillOpacity} />
            {/* Upward motion arcs */}
            <Path d="M80 24 Q90 14 100 24" strokeWidth={2.2} />
          </G>
        );

      case "arms":
        // Sculpted angled dumbbell + bicep curl motion arc
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Flexed bicep contour */}
            <Path
              d="M52 114 C46 92 56 66 76 62 C88 60 98 70 100 82 C110 76 122 82 126 94 C130 108 116 122 96 122 L62 122 Z"
              fill={accent}
              fillOpacity={fillOpacity}
            />
            {/* Dumbbell held aloft */}
            <Line x1="94" y1="36" x2="134" y2="54" strokeWidth={3.5} />
            <Rect x="84" y="26" width="10" height="22" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="132" y="44" width="10" height="22" rx="4" fill={accent} fillOpacity={fillOpacity} />
            {/* Curl arc */}
            <Path d="M44 62 A46 46 0 0 1 82 32" strokeDasharray="5 5" strokeWidth={2.4} />
          </G>
        );

      case "core":
        // Athletic plank / core stability mat + concentric core stability rings
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Core stability concentric rings */}
            <Circle cx="94" cy="64" r="34" strokeDasharray="5 6" strokeWidth={2} />
            <Circle cx="94" cy="64" r="20" strokeWidth={2} />
            {/* Athlete in plank pose */}
            <Circle cx="136" cy="78" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M44 106 L82 90 L126 84" strokeWidth={4} />
            <Path d="M122 86 L122 108 L136 108" strokeWidth={3.2} />
            <Path d="M44 106 L38 112" strokeWidth={3.2} />
            {/* Exercise mat */}
            <Rect x="26" y="114" width="130" height="8" rx="4" fill={accent} fillOpacity={fillOpacity} />
          </G>
        );

      case "cardio":
        // Heartbeat ECG pulse wave + sprinting athlete + speed streaks
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Heartbeat ECG pulse line */}
            {typeof Polyline === "function" ? (
              <Polyline
                points="22,46 56,46 66,24 78,66 90,34 100,46 154,46"
                strokeWidth={3.2}
              />
            ) : (
              <Path d="M22 46 L56 46 L66 24 L78 66 L90 34 L100 46 L154 46" strokeWidth={3.2} />
            )}
            {/* Sprinting silhouette */}
            <Circle cx="114" cy="70" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M108 80 L94 98 L112 108 L106 128" strokeWidth={3.4} />
            <Path d="M94 98 L74 104 L62 122" strokeWidth={3.4} />
            <Path d="M104 86 L124 90 L134 82" strokeWidth={3} />
            <Path d="M102 84 L82 82 L72 90" strokeWidth={3} />
            {/* Speed lines */}
            <Line x1="28" y1="84" x2="56" y2="84" strokeWidth={2.2} />
            <Line x1="22" y1="96" x2="48" y2="96" strokeWidth={2.2} />
            <Line x1="34" y1="108" x2="54" y2="108" strokeWidth={2.2} />
          </G>
        );

      case "full_body":
        // Kettlebell + balanced concentric energy rings
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            <Circle cx="94" cy="78" r="46" strokeDasharray="6 6" strokeWidth={2} />
            {/* Kettlebell handle */}
            <Path d="M72 60 C72 34 116 34 116 60" strokeWidth={4} />
            {/* Kettlebell body */}
            <Path
              d="M62 68 C54 84 58 118 76 124 L112 124 C130 118 134 84 126 68 C120 58 68 58 62 68 Z"
              fill={accent}
              fillOpacity={fillOpacity}
            />
            {/* Pulse emblem inside kettlebell */}
            <Path d="M76 92 L86 92 L92 80 L98 104 L104 92 L112 92" strokeWidth={2.6} />
          </G>
        );

      case "push":
        // Dynamic push-up silhouette + upward force chevrons
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Upward push chevrons */}
            <Path d="M78 44 L90 32 L102 44" strokeWidth={2.8} />
            <Path d="M78 58 L90 46 L102 58" strokeWidth={2.8} />
            {/* Athlete in push-up */}
            <Circle cx="134" cy="76" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M38 114 L82 94 L124 82" strokeWidth={4} />
            <Path d="M118 85 L126 114" strokeWidth={3.4} />
            <Path d="M108 88 L114 114" strokeWidth={3.4} />
            {/* Ground line */}
            <Line x1="28" y1="118" x2="150" y2="118" strokeWidth={2.5} />
          </G>
        );

      case "pull":
        // Pull-up bar + hanging athlete + upward pull arrows
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Pull-up rig bar */}
            <Line x1="30" y1="30" x2="150" y2="30" strokeWidth={4} />
            <Line x1="38" y1="30" x2="38" y2="128" strokeWidth={2.4} />
            <Line x1="142" y1="30" x2="142" y2="128" strokeWidth={2.4} />
            {/* Athlete pulling up */}
            <Circle cx="90" cy="48" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M64 30 L68 58 L90 62 L112 58 L116 30" strokeWidth={3.2} />
            <Path d="M90 62 L90 96" strokeWidth={4} />
            <Path d="M90 96 L80 122 M90 96 L100 122" strokeWidth={3.2} />
            {/* Upward pull vectors */}
            <Path d="M54 96 L54 74 M48 80 L54 74 L60 80" strokeWidth={2.2} />
            <Path d="M126 96 L126 74 M120 80 L126 74 L132 80" strokeWidth={2.2} />
          </G>
        );

      case "upper_body":
        // Heavy Olympic barbell with stacked weight plates + power arcs
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            <Line x1="18" y1="78" x2="162" y2="78" strokeWidth={4} />
            <Rect x="26" y="48" width="12" height="60" rx="5" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="42" y="56" width="10" height="44" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="56" y="64" width="8" height="28" rx="3" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="142" y="48" width="12" height="60" rx="5" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="128" y="56" width="10" height="44" rx="4" fill={accent} fillOpacity={fillOpacity} />
            <Rect x="116" y="64" width="8" height="28" rx="3" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M72 42 Q90 28 108 42" strokeWidth={2.4} />
            <Path d="M72 114 Q90 128 108 114" strokeWidth={2.4} />
          </G>
        );

      case "lower_body":
        // Heavy deadlift barbell on floor + hip-hinge lift arrows
        return (
          <G stroke={accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none">
            {/* Grounded bumper plates */}
            <Circle cx="44" cy="102" r="24" fill={accent} fillOpacity={fillOpacity} />
            <Circle cx="44" cy="102" r="8" />
            <Circle cx="136" cy="102" r="24" fill={accent} fillOpacity={fillOpacity} />
            <Circle cx="136" cy="102" r="8" />
            <Line x1="44" y1="102" x2="136" y2="102" strokeWidth={3.8} />
            {/* Hip-hinge athlete */}
            <Circle cx="102" cy="40" r="8" fill={accent} fillOpacity={fillOpacity} />
            <Path d="M98 48 L76 68 L90 102" strokeWidth={3.4} />
            <Path d="M76 68 L68 94 L72 124" strokeWidth={3.2} />
            <Path d="M94 56 L100 102" strokeWidth={3} />
            {/* Floor line */}
            <Line x1="18" y1="128" x2="162" y2="128" strokeWidth={2.4} />
          </G>
        );
    }
  };

  return (
    <View
      pointerEvents="none"
      testID={`workout-library-bg-${resolved}`}
      style={styles.backdrop}
    >
      <Svg width="180" height="148" viewBox="0 0 180 148" style={styles.svgArt}>
        {/* Soft radial-style accent halo */}
        <Circle cx="116" cy="84" r="64" fill={accent} fillOpacity={haloOpacity} />
        <Circle cx="132" cy="54" r="34" fill={accent} fillOpacity={haloOpacity * 0.8} />
        <G opacity={strokeOpacity}>{renderArtwork()}</G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    overflow: "hidden",
    alignItems: "flex-end",
    justifyContent: "flex-end",
  },
  svgArt: {
    marginRight: -10,
    marginBottom: -8,
  },
});
