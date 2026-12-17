import type {
  MemberWorkout,
  MemberWorkoutWarmup,
  MemberWorkoutWarmupExercise,
  MemberWorkoutWarmupFormulaStep,
} from "../types/member";
import { normalizeWorkoutGender } from "./genderWorkoutMedia";

export const WARMUP_THREE_STEP_FORMULA: MemberWorkoutWarmupFormulaStep[] = [
  {
    step: "1",
    title: "Raise",
    duration: "2–3 mins",
    description: "Light cardio movement to raise heart rate and break a light sweat.",
    svg_icon: "local_fire_department",
  },
  {
    step: "2",
    title: "Mobilize & Activate",
    duration: "3–4 mins",
    description: "Move the specific joints you are about to load and activate supporting muscles.",
    svg_icon: "self_improvement",
  },
  {
    step: "3",
    title: "Rehearse",
    duration: "2–3 mins",
    description: "Practice your first main exercise using bodyweight or very light load before working sets.",
    svg_icon: "fitness_center",
  },
];

export function resolveWarmupDrillSeconds(ex: {
  duration_seconds?: number;
  prescription?: string;
}): number {
  if (typeof ex.duration_seconds === "number" && Number.isFinite(ex.duration_seconds) && ex.duration_seconds > 0) {
    return Math.round(ex.duration_seconds);
  }
  const raw = String(ex.prescription ?? "").toLowerCase();
  const minMatch = /(\d+)\s*min/.exec(raw);
  if (minMatch) return Math.max(30, Number(minMatch[1]) * 60);
  const multSecMatch = /(\d+)\s*[x×]\s*(\d+)\s*s/.exec(raw);
  if (multSecMatch) return Math.max(20, Number(multSecMatch[1]) * Number(multSecMatch[2]) + 20);
  const secMatch = /(\d+)\s*s\b/.exec(raw);
  if (secMatch) return Math.max(20, Number(secMatch[1]));
  return 90;
}

type ProfileDef = Omit<MemberWorkoutWarmup, "formula_steps" | "exercises"> & {
  exercises: Array<
    Omit<MemberWorkoutWarmupExercise, "gender" | "image"> & {
      duration_seconds: number;
      rehearseFirst?: boolean;
    }
  >;
};

const PROFILES: Record<string, ProfileDef> = {
  upper_body: {
    profile_key: "upper_body",
    title: "Upper Body / Push-Pull Warm-Up",
    workout_match_label: "Upper Body / Push-Pull",
    focus_areas: "Shoulders, chest, upper back, elbows",
    duration_minutes: 7,
    svg_icon: "accessibility_new",
    exercises: [
      {
        name: "Light Cardio (Arm Swings / Rowing)",
        phase: "Raise",
        prescription: "2 min",
        cue: "Easy rhythmic pace with relaxed shoulders.",
        slug: "rowing_machine",
        svg_icon: "rowing",
        duration_seconds: 120,
      },
      {
        name: "Band Pull-Aparts & Scapular Push-Ups",
        phase: "Mobilize & Activate",
        prescription: "2 × 12",
        cue: "Squeeze shoulder blades smoothly.",
        slug: "band_pull_aparts",
        svg_icon: "accessibility_new",
        duration_seconds: 90,
      },
      {
        name: "Thoracic Rotations & Shoulder Openers",
        phase: "Mobilize & Activate",
        prescription: "8 / side",
        cue: "Rotate through upper back with square hips.",
        slug: "cross_chest_shoulder_stretches",
        svg_icon: "self_improvement",
        duration_seconds: 90,
      },
      {
        name: "Light Warm-Up Sets of First Lift",
        phase: "Rehearse",
        prescription: "1–2 light sets",
        cue: "40–50% working weight with braced core.",
        slug: "push-ups",
        svg_icon: "fitness_center",
        duration_seconds: 120,
        rehearseFirst: true,
      },
    ],
  },
  lower_body: {
    profile_key: "lower_body",
    title: "Lower Body / Leg Day Warm-Up",
    workout_match_label: "Lower Body / Leg Day",
    focus_areas: "Hips, knees, ankles, glutes, core",
    duration_minutes: 8,
    svg_icon: "directions_walk",
    exercises: [
      {
        name: "Incline Walk or Light Cycling",
        phase: "Raise",
        prescription: "2 min",
        cue: "Gentle warmth through quads and hips.",
        slug: "stationary_bike",
        svg_icon: "pedal_bike",
        duration_seconds: 120,
      },
      {
        name: "Leg Swings & Ankle Rocks",
        phase: "Mobilize & Activate",
        prescription: "10 / side",
        cue: "Smooth swings and knee-over-toe rocks.",
        slug: "side_leg_lift (using_resistance_bands)",
        svg_icon: "directions_walk",
        duration_seconds: 120,
      },
      {
        name: "Glute Bridges & Bodyweight Squats",
        phase: "Mobilize & Activate",
        prescription: "2 × 12",
        cue: "Pause at top of bridges, balanced squats.",
        slug: "glute_bridges",
        svg_icon: "sports_gymnastics",
        duration_seconds: 120,
      },
      {
        name: "Empty-Barbell or Goblet Warm-Up Squats",
        phase: "Rehearse",
        prescription: "1–2 light sets",
        cue: "Match stance width and depth lightly.",
        slug: "goblet_squat",
        svg_icon: "fitness_center",
        duration_seconds: 120,
        rehearseFirst: true,
      },
    ],
  },
  cardio: {
    profile_key: "cardio",
    title: "Running / Cardio Warm-Up",
    workout_match_label: "Running or Cardio",
    focus_areas: "Calves, hip flexors, hamstrings, lungs",
    duration_minutes: 8,
    svg_icon: "directions_run",
    exercises: [
      {
        name: "Brisk Walk into a Slow Jog",
        phase: "Raise",
        prescription: "3 min",
        cue: "Gradually lift cadence to a light jog.",
        slug: "treadmill_jog",
        svg_icon: "directions_run",
        duration_seconds: 180,
      },
      {
        name: "Walking Knee Hugs & Heel-to-Butt Kicks",
        phase: "Mobilize & Activate",
        prescription: "20m",
        cue: "Stay tall to open hips and hamstrings.",
        slug: "butt_kicks",
        svg_icon: "self_improvement",
        duration_seconds: 120,
      },
      {
        name: "A-Skips or High Knees",
        phase: "Mobilize & Activate",
        prescription: "2 × 20s",
        cue: "Soft mid-foot strike with crisp arm drive.",
        slug: "high_knees",
        svg_icon: "sprint",
        duration_seconds: 60,
      },
      {
        name: "Short Progressive Strides",
        phase: "Rehearse",
        prescription: "2–3 strides",
        cue: "Build smoothly to 75% effort then float down.",
        slug: "treadmill_running",
        svg_icon: "directions_run",
        duration_seconds: 120,
      },
    ],
  },
  full_body: {
    profile_key: "full_body",
    title: "HIIT / Full Body Warm-Up",
    workout_match_label: "HIIT or Full Body",
    focus_areas: "Total body joints, heart rate, core",
    duration_minutes: 7,
    svg_icon: "sports_gymnastics",
    exercises: [
      {
        name: "Jumping Jacks or Jump Rope",
        phase: "Raise",
        prescription: "2 min",
        cue: "Light landing on balls of feet.",
        slug: "jumping_jacks",
        svg_icon: "local_fire_department",
        duration_seconds: 120,
      },
      {
        name: "World's Greatest Stretch (Lunge + Twist)",
        phase: "Mobilize & Activate",
        prescription: "5 / side",
        cue: "Elbow to instep then reach skyward.",
        slug: "lunges",
        svg_icon: "self_improvement",
        duration_seconds: 120,
      },
      {
        name: "Inchworms to Push-Up",
        phase: "Mobilize & Activate",
        prescription: "6–8 reps",
        cue: "Walk out to braced plank, 1 clean push-up.",
        slug: "push-ups",
        svg_icon: "sports_gymnastics",
        duration_seconds: 90,
      },
      {
        name: "Low-Impact Rehearsal of Circuit Moves",
        phase: "Rehearse",
        prescription: "1–2 light rounds",
        cue: "Smooth half-speed practice before working sets.",
        slug: "bodyweight_squats",
        svg_icon: "exercise",
        duration_seconds: 90,
        rehearseFirst: true,
      },
    ],
  },
  core: {
    profile_key: "core",
    title: "Core & Abs Warm-Up",
    workout_match_label: "Core & Abs",
    focus_areas: "Spine, hip flexors, obliques, deep core",
    duration_minutes: 6,
    svg_icon: "self_improvement",
    exercises: [
      {
        name: "Light Jumping Jacks or Brisk March",
        phase: "Raise",
        prescription: "2 min",
        cue: "Gentle heart-rate lift with loose arms.",
        slug: "jumping_jacks",
        svg_icon: "local_fire_department",
        duration_seconds: 120,
      },
      {
        name: "Cat-Cow Spine Mobility & Glute Bridges",
        phase: "Mobilize & Activate",
        prescription: "2 × 10",
        cue: "Smooth spine motion and glute squeeze.",
        slug: "cat_stretches",
        svg_icon: "self_improvement",
        duration_seconds: 90,
      },
      {
        name: "High-Plank Bracing Activation",
        phase: "Mobilize & Activate",
        prescription: "2 × 20s",
        cue: "Exhale, ribs down, neutral lower back.",
        slug: "plank",
        svg_icon: "sports_gymnastics",
        duration_seconds: 60,
      },
      {
        name: "Slow Controlled Core Rehearsal",
        phase: "Rehearse",
        prescription: "1 light set",
        cue: "8 slow bodyweight reps of opening move.",
        slug: "russian_twists",
        svg_icon: "exercise",
        duration_seconds: 90,
        rehearseFirst: true,
      },
    ],
  },
  sports: {
    profile_key: "sports",
    title: "Sports & Agility Warm-Up",
    workout_match_label: "Sports (Cricket, Football, etc.)",
    focus_areas: "Multi-directional agility, reaction, joints",
    duration_minutes: 9,
    svg_icon: "sports_soccer",
    exercises: [
      {
        name: "Light Jog + Side Shuffles + Carioca",
        phase: "Raise",
        prescription: "3 min",
        cue: "Stay light across forward & lateral steps.",
        slug: "treadmill_jog",
        svg_icon: "directions_run",
        duration_seconds: 180,
      },
      {
        name: 'Dynamic Hip Openers ("Open / Close Gate")',
        phase: "Mobilize & Activate",
        prescription: "10 / side",
        cue: "High knee out and in to unlock hips.",
        slug: "side_lunge",
        svg_icon: "self_improvement",
        duration_seconds: 120,
      },
      {
        name: "Pogo Hops & Decelerations",
        phase: "Mobilize & Activate",
        prescription: "2 × 15s",
        cue: "Springy ankles and crisp landing control.",
        slug: "jump_rope",
        svg_icon: "sprint",
        duration_seconds: 90,
      },
      {
        name: "Light Practice Drills (Throws, Dribbles, Swings)",
        phase: "Rehearse",
        prescription: "2–3 min",
        cue: "Ramp gradually from 50% to 80% game speed.",
        slug: "kettlebell_swings",
        svg_icon: "sports_cricket",
        duration_seconds: 150,
      },
    ],
  },
};

export function classifyWarmupProfileKey(input: {
  workoutType?: string | null;
  category?: string | null;
  title?: string | null;
  goal?: string | null;
}): keyof typeof PROFILES {
  const wt = String(input.workoutType ?? "").trim().toLowerCase();
  if (["chest", "back", "shoulders", "arms", "push", "pull", "upper_body"].includes(wt)) {
    return "upper_body";
  }
  if (["legs", "lower_body"].includes(wt)) return "lower_body";
  if (wt === "cardio") return "cardio";
  if (wt === "core") return "core";
  if (wt === "full_body") return "full_body";
  if (wt === "sports") return "sports";

  const combined = `${input.category ?? ""} ${input.title ?? ""} ${input.goal ?? ""}`.toLowerCase();
  if (/cricket|football|soccer|basketball|tennis|badminton|sport|agility|athletic/.test(combined)) {
    return "sports";
  }
  if (/cardio|run|jog|sprint|treadmill|endurance|conditioning|stamina/.test(combined)) {
    return "cardio";
  }
  if (/leg|glute|lower|squat|deadlift|hamstring|quad|calf/.test(combined)) {
    return "lower_body";
  }
  if (/hiit|full body|full-body|circuit|total body|metabolic/.test(combined)) {
    return "full_body";
  }
  if (/core|abs|abdominal|oblique|plank/.test(combined)) {
    return "core";
  }
  if (/upper|chest|back|shoulder|arm|bicep|tricep|push|pull|bench|row/.test(combined)) {
    return "upper_body";
  }
  return "full_body";
}

function extractFirstExerciseNameAndSlug(workout?: MemberWorkout | null): {
  name: string | null;
  slug: string | null;
} {
  if (!workout) return { name: null, slug: null };
  const todayObj = workout.today_workout as Record<string, unknown> | null | undefined;
  let candidates: Record<string, unknown>[] = [];
  if (todayObj && Array.isArray(todayObj.exercises)) {
    candidates = todayObj.exercises.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"));
  }
  if (!candidates.length && Array.isArray(workout.sessions)) {
    for (const sess of workout.sessions) {
      if (sess && typeof sess === "object" && Array.isArray((sess as Record<string, unknown>).exercises)) {
        candidates = ((sess as Record<string, unknown>).exercises as unknown[]).filter(
          (x): x is Record<string, unknown> => Boolean(x && typeof x === "object"),
        );
        if (candidates.length) break;
      }
    }
    if (!candidates.length) {
      candidates = workout.sessions.filter(
        (x): x is Record<string, unknown> =>
          Boolean(x && typeof x === "object" && ((x as Record<string, unknown>).name || (x as Record<string, unknown>).exercise_name)),
      );
    }
  }
  const first = candidates[0];
  if (!first) return { name: null, slug: null };
  const name = String(first.name ?? first.exercise_name ?? first.title ?? "").trim() || null;
  const slug = String(first.slug ?? first.exerciseId ?? first.exercise_id ?? "").trim().toLowerCase() || null;
  return { name, slug };
}

export function resolveWarmupForWorkout(
  workout: MemberWorkout | null | undefined,
  memberGender?: string | null,
): MemberWorkoutWarmup | null {
  if (!workout) return null;
  const gender = normalizeWorkoutGender(memberGender);
  const folder = gender === "Female" ? "female_image" : "male_image";

  if (workout.warmup && Array.isArray(workout.warmup.exercises) && workout.warmup.exercises.length > 0) {
    return {
      ...workout.warmup,
      formula_steps:
        Array.isArray(workout.warmup.formula_steps) && workout.warmup.formula_steps.length > 0
          ? workout.warmup.formula_steps
          : WARMUP_THREE_STEP_FORMULA,
      exercises: workout.warmup.exercises.map((ex) => ({
        ...ex,
        gender,
        image: `${folder}/${ex.slug}.gif`,
        duration_seconds: resolveWarmupDrillSeconds(ex),
      })),
    };
  }

  const profileKey = classifyWarmupProfileKey({
    workoutType: workout.workout_type,
    category: workout.category,
    title: workout.workout_plan_name,
    goal: workout.goal,
  });
  const profile = PROFILES[profileKey] ?? PROFILES.full_body;
  const first = extractFirstExerciseNameAndSlug(workout);

  return {
    profile_key: profile.profile_key,
    title: profile.title,
    workout_match_label: profile.workout_match_label,
    focus_areas: profile.focus_areas,
    duration_minutes: profile.duration_minutes,
    svg_icon: profile.svg_icon,
    formula_steps: WARMUP_THREE_STEP_FORMULA,
    exercises: profile.exercises.map((ex) => {
      const name = ex.rehearseFirst && first.name ? `Light Warm-Up Sets: ${first.name}` : ex.name;
      const slug = ex.rehearseFirst && first.slug ? first.slug : ex.slug;
      return {
        name,
        phase: ex.phase,
        prescription: ex.prescription,
        cue: ex.cue,
        slug,
        gender,
        image: `${folder}/${slug}.gif`,
        svg_icon: ex.svg_icon,
        duration_seconds: ex.duration_seconds,
      };
    }),
  };
}

export function resolveWarmupForDaySlot(
  slot: {
    workoutTitle?: string | null;
    focus?: string | null;
    workoutKey?: string | null;
    isRestDay?: boolean;
    isSubscriptionValid?: boolean;
  } | null,
  memberGender?: string | null,
): MemberWorkoutWarmup | null {
  if (!slot || slot.isRestDay || slot.isSubscriptionValid === false) return null;
  const gender = normalizeWorkoutGender(memberGender);
  const folder = gender === "Female" ? "female_image" : "male_image";
  const profileKey = classifyWarmupProfileKey({
    workoutType: slot.workoutKey,
    category: slot.focus,
    title: slot.workoutTitle,
    goal: slot.focus,
  });
  const profile = PROFILES[profileKey] ?? PROFILES.full_body;

  return {
    profile_key: profile.profile_key,
    title: profile.title,
    workout_match_label: profile.workout_match_label,
    focus_areas: profile.focus_areas,
    duration_minutes: profile.duration_minutes,
    svg_icon: profile.svg_icon,
    formula_steps: WARMUP_THREE_STEP_FORMULA,
    exercises: profile.exercises.map((ex) => ({
      name: ex.name,
      phase: ex.phase,
      prescription: ex.prescription,
      cue: ex.cue,
      slug: ex.slug,
      gender,
      image: `${folder}/${ex.slug}.gif`,
      svg_icon: ex.svg_icon,
      duration_seconds: ex.duration_seconds,
    })),
  };
}
