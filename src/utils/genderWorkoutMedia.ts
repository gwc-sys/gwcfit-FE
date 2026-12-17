import type { ImageSourcePropType } from "react-native";

import type { GenderExerciseAsset, GenderExerciseGroup } from "../data/genderExerciseLibrary";
import type { WorkoutGender } from "../types/fitness";

export type ResolvedGenderWorkoutMedia = {
  gender: WorkoutGender;
  image: ImageSourcePropType | null;
  assetPath: string | null;
  matchedSlug: string | null;
  category: GenderExerciseGroup;
  isExactMatch: boolean;
};

type GenderLibraryMap = Record<WorkoutGender, GenderExerciseAsset[]>;

let cachedLibrary: GenderLibraryMap | null | undefined;

function getGenderLibrary(): GenderLibraryMap | null {
  if (cachedLibrary !== undefined) return cachedLibrary;
  try {
    // Loaded lazily so plain Node unit tests without Metro require.context degrade gracefully to SVG.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("../data/genderExerciseLibrary") as {
      genderExerciseLibrary?: GenderLibraryMap;
    };
    if (
      mod?.genderExerciseLibrary &&
      Array.isArray(mod.genderExerciseLibrary.Male) &&
      Array.isArray(mod.genderExerciseLibrary.Female)
    ) {
      cachedLibrary = mod.genderExerciseLibrary;
      return cachedLibrary;
    }
  } catch {
    // Metro require.context unavailable in this runtime; caller uses Male/Female SVG fallback.
  }
  cachedLibrary = null;
  return null;
}

export function parseExplicitWorkoutGender(raw?: string | null): WorkoutGender | null {
  const cleaned = String(raw ?? "").trim().toLowerCase();
  if (!cleaned) return null;
  if (cleaned === "female" || cleaned === "f" || cleaned === "woman" || cleaned.startsWith("female")) {
    return "Female";
  }
  if (cleaned === "male" || cleaned === "m" || cleaned === "man" || cleaned.startsWith("male")) {
    return "Male";
  }
  return null;
}

export function normalizeWorkoutGender(raw?: string | null): WorkoutGender {
  return parseExplicitWorkoutGender(raw) ?? "Male";
}

export function resolveEffectiveMemberGender(
  memberGender?: string | null,
  sessionGender?: string | null,
): WorkoutGender {
  // Member profile gender takes precedence so changing Male <-> Female updates all workout visuals immediately.
  return (
    parseExplicitWorkoutGender(memberGender) ??
    parseExplicitWorkoutGender(sessionGender) ??
    "Male"
  );
}

export function inferWorkoutVisualCategory(input: {
  group?: string | null;
  category?: string | null;
  name?: string | null;
  slug?: string | null;
}): GenderExerciseGroup {
  const combined = `${input.group ?? ""} ${input.category ?? ""} ${input.name ?? ""} ${input.slug ?? ""}`.toLowerCase();
  if (/mobility|stretch|recovery|yoga|pilates|warm.?up|foam/.test(combined)) {
    return "Mobility & Recovery";
  }
  if (/cardio|run|treadmill|row|bike|cycling|jump_?rope|burpee|battle_?rope|hiit|endurance|conditioning/.test(combined)) {
    return "Cardio";
  }
  if (/core|abs|plank|crunch|twist|leg_?raise|mountain_?climber|sit.?up/.test(combined)) {
    return "Core";
  }
  if (/leg|glute|squat|lunge|calf|hamstring|quad|deadlift|hip_?thrust|lower/.test(combined)) {
    return "Legs & Glutes";
  }
  if (/shoulder|delt|lateral_?raise|front_?raise|upright_?row|shrug|overhead_?press/.test(combined)) {
    return "Shoulders";
  }
  if (/arm|bicep|tricep|curl|pushdown|skull_?crusher|dip|forearm/.test(combined)) {
    return "Arms";
  }
  if (/chest|bench|pec|push.?up|flye|fly|upper.?push|push\b/.test(combined)) {
    return "Chest";
  }
  if (/back|lat|pulldown|pull.?up|chin.?up|row|pull\b/.test(combined)) {
    return "Back";
  }
  return "Full Body";
}

const REPRESENTATIVE_SLUGS_BY_CATEGORY: Record<GenderExerciseGroup, readonly string[]> = {
  Chest: ["bench_press", "dumbbell_bench_press", "push-ups"],
  Back: ["lat_pulldown_machine", "bent_over_rows", "seated_cable_rows"],
  "Legs & Glutes": ["barbell_squats", "goblet_squat", "lunges"],
  Shoulders: ["dumbbell_shoulder_press", "shoulder_press", "lateral_raises"],
  Arms: ["standing_bicep_curls", "bicep_curls", "tricep_pushdowns"],
  Core: ["plank", "russian_twists", "bicycle_crunches"],
  Cardio: ["treadmill_running", "jump_rope", "burpees"],
  "Mobility & Recovery": ["stretching", "cat_stretches", "downward_dog"],
  "Full Body": ["goblet_squat", "burpees", "kettlebell_swings"],
};

function normalizeTokenKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9]+/g, "")
    .replace(/s$/, "");
}

function findInGenderLibrary(
  library: GenderExerciseAsset[],
  slugRaw: string,
  nameRaw: string,
  category: GenderExerciseGroup,
): { asset: GenderExerciseAsset; exact: boolean } | null {
  if (!library.length) return null;

  const slugLower = slugRaw.trim().toLowerCase();
  const nameLower = nameRaw.trim().toLowerCase();
  const normSlug = slugLower ? normalizeTokenKey(slugLower) : "";
  const normName = nameLower ? normalizeTokenKey(nameLower) : "";

  // 1. Exact slug or title match
  for (const item of library) {
    if (slugLower && item.slug.toLowerCase() === slugLower) {
      return { asset: item, exact: true };
    }
    if (nameLower && item.title.toLowerCase() === nameLower) {
      return { asset: item, exact: true };
    }
  }

  // 2. Normalized slug/title match (handles hyphen vs underscore & plural variations)
  if (normSlug || normName) {
    for (const item of library) {
      const itemNormSlug = normalizeTokenKey(item.slug);
      const itemNormTitle = normalizeTokenKey(item.title);
      if (
        (normSlug && (itemNormSlug === normSlug || itemNormTitle === normSlug)) ||
        (normName && (itemNormSlug === normName || itemNormTitle === normName))
      ) {
        return { asset: item, exact: true };
      }
    }
  }

  // 3. Substring / token overlap match for custom trainer exercise names
  if (normName && normName.length >= 4) {
    for (const item of library) {
      const itemNormTitle = normalizeTokenKey(item.title);
      if (
        itemNormTitle.length >= 4 &&
        (itemNormTitle.includes(normName) || normName.includes(itemNormTitle))
      ) {
        return { asset: item, exact: false };
      }
    }
  }

  // 4. Category representative GIF from the same gender's library
  const preferredSlugs = REPRESENTATIVE_SLUGS_BY_CATEGORY[category] ?? REPRESENTATIVE_SLUGS_BY_CATEGORY["Full Body"];
  for (const candidateSlug of preferredSlugs) {
    const rep = library.find((item) => item.slug.toLowerCase() === candidateSlug);
    if (rep) return { asset: rep, exact: false };
  }

  const sameGroup = library.find((item) => item.group === category);
  if (sameGroup) return { asset: sameGroup, exact: false };

  return null;
}

export function resolveGenderExerciseMedia(params: {
  memberGender?: string | null;
  sessionGender?: string | null;
  exerciseId?: string | null;
  slug?: string | null;
  name?: string | null;
  group?: string | null;
  category?: string | null;
  libraryOverride?: GenderLibraryMap | null;
}): ResolvedGenderWorkoutMedia {
  const gender = resolveEffectiveMemberGender(params.memberGender, params.sessionGender);
  const category = inferWorkoutVisualCategory({
    group: params.group,
    category: params.category,
    name: params.name,
    slug: params.slug ?? params.exerciseId,
  });

  const libraryMap =
    params.libraryOverride !== undefined ? params.libraryOverride : getGenderLibrary();
  const genderList = libraryMap?.[gender] ?? [];
  const slugCandidate = String(params.slug ?? params.exerciseId ?? "");
  const nameCandidate = String(params.name ?? "");

  const matched = findInGenderLibrary(genderList, slugCandidate, nameCandidate, category);
  if (matched) {
    return {
      gender,
      image: matched.asset.image,
      assetPath: matched.asset.assetPath,
      matchedSlug: matched.asset.slug,
      category,
      isExactMatch: matched.exact,
    };
  }

  return {
    gender,
    image: null,
    assetPath: null,
    matchedSlug: null,
    category,
    isExactMatch: false,
  };
}
