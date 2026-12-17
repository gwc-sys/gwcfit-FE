const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const React = require("react");
const jsxRuntime = require("react/jsx-runtime");

const ROOT = path.resolve(__dirname, "../../..");

function transpileAndRun(filePath, customRequire) {
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: filePath,
  });
  const mod = { exports: {} };
  const req = (id) => {
    if (id === "react/jsx-runtime" || id === "react/jsx-dev-runtime") return jsxRuntime;
    return customRequire(id);
  };
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, req, mod, filePath, path.dirname(filePath));
  return mod.exports;
}

function createHost(name) {
  const Comp = ({ children, ...props }) => React.createElement(name, props, children);
  Comp.displayName = name;
  return Comp;
}

function makeReactNativeMock() {
  return {
    View: createHost("View"),
    Text: createHost("Text"),
    Image: createHost("Image"),
    Pressable: createHost("Pressable"),
    ScrollView: createHost("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      flatten: (s) => (Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : s || {}),
      hairlineWidth: 1,
    },
  };
}

function walkTree(node, fn) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((c) => walkTree(c, fn));
    return;
  }
  fn(node);
  if (node.props && node.props.children) walkTree(node.props.children, fn);
}

function collectText(node) {
  const out = [];
  walkTree(node, (el) => {
    if (typeof el === "string" || typeof el === "number") out.push(String(el));
    if (el && el.props && typeof el.props.children === "string") out.push(el.props.children);
    if (el && el.props && typeof el.props.children === "number") out.push(String(el.props.children));
  });
  return out;
}

function createHookRunner() {
  const states = [];
  let idx = 0;
  return {
    react: {
      ...React,
      useState(initial) {
        const i = idx++;
        if (states.length <= i) states.push(typeof initial === "function" ? initial() : initial);
        const setState = (next) => {
          states[i] = typeof next === "function" ? next(states[i]) : next;
        };
        return [states[i], setState];
      },
      useMemo(fn) {
        return fn();
      },
      useEffect() {},
    },
    reset() {
      idx = 0;
    },
  };
}

test("1. GoogleWarmupSvg embeds all 15 official Google Material Symbols SVG paths (viewBox 0 -960 960 960)", () => {
  const svgMod = transpileAndRun(
    path.join(ROOT, "components/GoogleWarmupSvg.tsx"),
    (id) => {
      if (id === "react") return React;
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHost("Svg"),
          Path: createHost("Path"),
        };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      return require(id);
    },
  );

  const keys = Object.keys(svgMod.GOOGLE_MATERIAL_WARMUP_PATHS);
  assert.ok(keys.length >= 15, `Expected >= 15 Google Material SVG paths, got ${keys.length}`);

  for (const key of keys) {
    const el = svgMod.GoogleWarmupSvg({ name: key, size: 20, color: "#E91E63" });
    assert.equal(el.props.viewBox, "0 -960 960 960");
    assert.equal(el.props.testID, `google-warmup-svg-${key}`);
    let foundPath = null;
    walkTree(el, (n) => {
      const typeName = typeof n?.type === "string" ? n.type : n?.type?.displayName;
      if (typeName === "Path") foundPath = n.props.d;
    });
    assert.ok(foundPath && foundPath.length > 40, `Expected non-empty Google SVG path for ${key}`);
  }
});

test("2. workoutWarmup matches every workout type with 3-Step Formula, rehearsal personalization & Male/Female assets", () => {
  const mediaMod = transpileAndRun(
    path.join(ROOT, "utils/genderWorkoutMedia.ts"),
    () => ({}),
  );
  const warmupMod = transpileAndRun(
    path.join(ROOT, "utils/workoutWarmup.ts"),
    (id) => {
      if (id.includes("genderWorkoutMedia")) return mediaMod;
      return require(id);
    },
  );

  // Upper Body (Chest) -> Band pull-aparts + Light Warm-Up Sets: Bench Press + Female GIFs
  const chestWarmup = warmupMod.resolveWarmupForWorkout(
    {
      workout_plan_uuid: "w-chest",
      workout_plan_name: "Chest Workout",
      workout_type: "chest",
      category: "Chest",
      goal: "Chest Strength",
      level: "Intermediate",
      sessions: [{ exercises: [{ name: "Bench Press", slug: "bench_press" }] }],
    },
    "Female",
  );
  assert.equal(chestWarmup.profile_key, "upper_body");
  assert.equal(chestWarmup.focus_areas, "Shoulders, chest, upper back, elbows");
  assert.deepEqual(
    chestWarmup.formula_steps.map((s) => s.title),
    ["Raise", "Mobilize & Activate", "Rehearse"],
  );
  assert.equal(chestWarmup.exercises.length, 4);
  assert.equal(chestWarmup.exercises[3].name, "Light Warm-Up Sets: Bench Press");
  assert.equal(chestWarmup.exercises[0].image, "female_image/rowing_machine.gif");

  // Lower Body (Legs) -> Glute bridges & bodyweight squats + Male GIFs
  const legsWarmup = warmupMod.resolveWarmupForWorkout(
    {
      workout_plan_uuid: "w-legs",
      workout_plan_name: "Legs & Glutes Workout",
      workout_type: "legs",
      category: "Legs & Glutes",
      goal: "Lower Body Strength",
      level: "Intermediate",
      sessions: [{ exercises: [{ name: "Barbell Squats", slug: "barbell_squats" }] }],
    },
    "Male",
  );
  assert.equal(legsWarmup.profile_key, "lower_body");
  assert.equal(legsWarmup.exercises[0].image, "male_image/stationary_bike.gif");
  assert.match(legsWarmup.exercises[2].name, /Glute Bridges & Bodyweight Squats/i);

  // Running / Cardio -> A-Skips or High Knees
  const cardioWarmup = warmupMod.resolveWarmupForDaySlot(
    { workoutTitle: "Cardio & Conditioning Workout", focus: "Cardio", workoutKey: "cardio", isRestDay: false },
    "Female",
  );
  assert.equal(cardioWarmup.profile_key, "cardio");
  assert.equal(cardioWarmup.svg_icon, "directions_run");

  // HIIT / Full Body -> World's Greatest Stretch + Inchworms
  const hiitWarmup = warmupMod.resolveWarmupForDaySlot(
    { workoutTitle: "Full Body Foundation Workout", focus: "Full Body", workoutKey: "full_body", isRestDay: false },
    "Male",
  );
  assert.equal(hiitWarmup.profile_key, "full_body");
  assert.match(hiitWarmup.exercises[1].name, /World's Greatest Stretch/i);

  // Sports (Cricket, Football)
  const sportsWarmup = warmupMod.resolveWarmupForDaySlot(
    { workoutTitle: "Cricket & Football Agility Session", focus: "Sports Agility", isRestDay: false },
    "Male",
  );
  assert.equal(sportsWarmup.profile_key, "sports");
  assert.equal(sportsWarmup.svg_icon, "sports_soccer");

  // Rest day returns null (no warm-up card on Sunday Rest & Recovery!)
  assert.equal(
    warmupMod.resolveWarmupForDaySlot({ workoutTitle: "Rest & Recovery", isRestDay: true }, "Male"),
    null,
  );
});

test("3. WorkoutWarmupCard stays compact (no verbose cues, no manual checkboxes, no iOS style callbacks) & renders MM:SS drill timers", () => {
  const rn = makeReactNativeMock();
  const runner = createHookRunner();
  const mediaMod = transpileAndRun(path.join(ROOT, "utils/genderWorkoutMedia.ts"), () => ({}));
  const warmupMod = transpileAndRun(path.join(ROOT, "utils/workoutWarmup.ts"), (id) =>
    id.includes("genderWorkoutMedia") ? mediaMod : require(id),
  );
  const svgMod = transpileAndRun(path.join(ROOT, "components/GoogleWarmupSvg.tsx"), (id) => {
    if (id === "react") return React;
    if (id === "react-native-svg") return { __esModule: true, default: createHost("Svg"), Path: createHost("Path") };
    if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
    return require(id);
  });

  const cardMod = transpileAndRun(path.join(ROOT, "components/WorkoutWarmupCard.tsx"), (id) => {
    if (id === "react") return runner.react;
    if (id === "react-native") return rn;
    if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
    if (id.includes("genderWorkoutMedia")) return mediaMod;
    if (id.includes("workoutWarmup")) return warmupMod;
    if (id.includes("GoogleWarmupSvg")) return svgMod;
    return require(id);
  });

  const warmup = warmupMod.resolveWarmupForDaySlot(
    { workoutTitle: "Back Workout", focus: "Back", workoutKey: "back", isRestDay: false },
    "Female",
  );

  // Initially collapsed (compact 2-line header + visible static-styled action buttons)
  runner.reset();
  const collapsedTree = cardMod.WorkoutWarmupCard({
    warmup,
    memberGender: "Female",
    dark: false,
    dayContextLabel: "Today",
    onStartMainWorkout: () => {},
  });
  const collapsedTexts = collectText(collapsedTree);
  assert.ok(collapsedTexts.includes("Upper Body / Push-Pull Warm-Up"));
  assert.ok(collapsedTexts.includes("Today • 7 min • 4 drills"));
  assert.ok(collapsedTexts.includes("0/4"));
  assert.ok(!collapsedTexts.includes("1. Raise"), "Truncated 3-chip formula bar must not bloat card");

  // Ensure ZERO Pressables pass style callback functions (which NativeWind flattens to invisible on iOS)
  walkTree(collapsedTree, (n) => {
    const typeName = typeof n?.type === "string" ? n.type : n?.type?.displayName;
    if (typeName === "Pressable") {
      assert.notEqual(
        typeof n.props.style,
        "function",
        `Pressable "${n.props.accessibilityLabel}" must use static styles so buttons stay visible on iOS`,
      );
    }
  });

  // Tap header to expand -> shows compact drill rows with MM:SS timers, ZERO manual checkboxes, ZERO verbose cues
  let headerBtn = null;
  walkTree(collapsedTree, (n) => {
    if (n?.props?.accessibilityLabel === "Expand Upper Body / Push-Pull Warm-Up") headerBtn = n;
  });
  assert.ok(headerBtn, "Header expand button should exist");
  headerBtn.props.onPress();

  runner.reset();
  const expandedTree = cardMod.WorkoutWarmupCard({
    warmup,
    memberGender: "Female",
    dark: false,
    dayContextLabel: "Today",
    onStartMainWorkout: () => {},
  });
  const expandedTexts = collectText(expandedTree);
  assert.ok(expandedTexts.includes("Band Pull-Aparts & Scapular Push-Ups"));
  assert.ok(expandedTexts.includes("02:00"), "Should display MM:SS drill countdown duration");
  assert.ok(expandedTexts.includes("01:30"), "Should display MM:SS drill countdown duration");
  assert.ok(!expandedTexts.includes("1. Raise"), "No redundant formula chip row");
  assert.ok(!expandedTexts.includes(warmup.exercises[0].cue), "No lengthy 2-line coaching paragraphs on drill cards");

  // Verify ZERO manual checkboxes — tick marks appear ONLY automatically when timers complete!
  const manualCheckboxes = [];
  walkTree(expandedTree, (n) => {
    if (n?.props?.accessibilityRole === "checkbox") manualCheckboxes.push(n);
  });
  assert.equal(manualCheckboxes.length, 0, "Drills must not have manual empty checkboxes");
});

test("4. computeDayWorkoutGoalData adds warm-up duration to Workout Goal target & credits live warm-up completion", () => {
  const assignedMod = transpileAndRun(path.join(ROOT, "utils/assignedWorkoutPlans.ts"), (id) => require(id));
  const metricsMod = transpileAndRun(path.join(ROOT, "utils/workoutGoalMetrics.ts"), (id) =>
    id.includes("assignedWorkoutPlans") ? assignedMod : require(id),
  );

  const todayWorkout = {
    workout_plan_uuid: "w-back",
    workout_plan_name: "Back Workout",
    goal: "Back Strength",
    level: "Intermediate",
    completion_status: "not_started",
    is_assigned_today: true,
    completed_today: false,
    sessions: [
      {
        duration_minutes: 48,
        exercises: [{ name: "Lat Pulldown", sets: 4, reps: "10" }],
      },
    ],
    warmup: {
      profile_key: "upper_body",
      title: "Upper Body / Push-Pull Warm-Up",
      workout_match_label: "Upper Body / Push-Pull",
      focus_areas: "Shoulders, chest, upper back, elbows",
      duration_minutes: 7,
      svg_icon: "accessibility_new",
      formula_steps: [],
      exercises: [],
    },
  };

  // Before warm-up finishes: durationTarget = 48 + 7 = 55m, done = 0m
  const before = metricsMod.computeDayWorkoutGoalData([todayWorkout], { today: new Date(2026, 11, 10) });
  assert.equal(before.durationTarget, 55);
  assert.equal(before.warmupDurationMinutes, 7);
  assert.equal(before.duration, 0);

  // After warm-up finishes (7 min): Workout Goal duration immediately shows 7m / 55m
  const afterWarmup = metricsMod.computeDayWorkoutGoalData([todayWorkout], {
    today: new Date(2026, 11, 10),
    completedWarmupMinutes: 7,
  });
  assert.equal(afterWarmup.durationTarget, 55);
  assert.equal(afterWarmup.duration, 7);

  // After main workout completes: full 55m done (no double-counting warm-up!)
  const afterWorkout = metricsMod.computeDayWorkoutGoalData(
    [{ ...todayWorkout, completed_today: true, completion_status: "completed" }],
    { today: new Date(2026, 11, 10), completedWarmupMinutes: 7 },
  );
  assert.equal(afterWorkout.duration, 55);
  assert.equal(afterWorkout.completed, 1);
});

test("5. Auto-timed Warm-Up ticks drills automatically when timer finishes, supports Pause/Resume & Stop, 1-min auto-next & manual Start Workout", () => {
  const rn = makeReactNativeMock();
  const states = [];
  const effectSlots = [];
  let stateCursor = 0;
  let effectCursor = 0;
  let pendingEffects = [];

  const depsChanged = (prev, next) => {
    if (!prev || !next || prev.length !== next.length) return true;
    for (let i = 0; i < next.length; i += 1) {
      if (!Object.is(prev[i], next[i])) return true;
    }
    return false;
  };

  const hookReact = {
    ...React,
    useState(initial) {
      const i = stateCursor++;
      if (states.length <= i) states.push(typeof initial === "function" ? initial() : initial);
      const setState = (next) => {
        states[i] = typeof next === "function" ? next(states[i]) : next;
      };
      return [states[i], setState];
    },
    useMemo(fn) {
      return fn();
    },
    useEffect(fn, deps) {
      const i = effectCursor++;
      const slot = effectSlots[i];
      if (!slot || depsChanged(slot.deps, deps)) {
        pendingEffects.push({ i, fn, deps });
      }
    },
  };

  // Mock global setInterval/clearInterval so timer ticks run deterministically
  const origSetInterval = global.setInterval;
  const origClearInterval = global.clearInterval;
  const activeIntervals = new Map();
  let nextTimerId = 1;
  global.setInterval = (cb) => {
    const id = nextTimerId++;
    activeIntervals.set(id, cb);
    return id;
  };
  global.clearInterval = (id) => {
    activeIntervals.delete(id);
  };

  const cleanupAllEffects = () => {
    effectSlots.forEach((slot) => {
      if (slot && typeof slot.cleanup === "function") slot.cleanup();
    });
    effectSlots.length = 0;
    states.length = 0;
    activeIntervals.clear();
  };

  try {
    const mediaMod = transpileAndRun(path.join(ROOT, "utils/genderWorkoutMedia.ts"), () => ({}));
    const warmupMod = transpileAndRun(path.join(ROOT, "utils/workoutWarmup.ts"), (id) =>
      id.includes("genderWorkoutMedia") ? mediaMod : require(id),
    );
    const svgMod = transpileAndRun(path.join(ROOT, "components/GoogleWarmupSvg.tsx"), (id) => {
      if (id === "react") return React;
      if (id === "react-native-svg") return { __esModule: true, default: createHost("Svg"), Path: createHost("Path") };
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      return require(id);
    });
    const cardMod = transpileAndRun(path.join(ROOT, "components/WorkoutWarmupCard.tsx"), (id) => {
      if (id === "react") return hookReact;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("genderWorkoutMedia")) return mediaMod;
      if (id.includes("workoutWarmup")) return warmupMod;
      if (id.includes("GoogleWarmupSvg")) return svgMod;
      return require(id);
    });

    const renderAndFlush = (props) => {
      let tree = null;
      for (let pass = 0; pass < 4; pass += 1) {
        stateCursor = 0;
        effectCursor = 0;
        pendingEffects = [];
        tree = cardMod.WorkoutWarmupCard(props);
        if (pendingEffects.length === 0) break;
        const toRun = [...pendingEffects];
        pendingEffects = [];
        for (const eff of toRun) {
          if (effectSlots[eff.i]?.cleanup) effectSlots[eff.i].cleanup();
          const cleanup = eff.fn();
          effectSlots[eff.i] = { deps: eff.deps, cleanup: typeof cleanup === "function" ? cleanup : null };
        }
      }
      return tree;
    };

    const tickSeconds = (props, count = 1) => {
      let tree = null;
      for (let t = 0; t < count; t += 1) {
        for (const cb of Array.from(activeIntervals.values())) cb();
        tree = renderAndFlush(props);
      }
      return tree;
    };

    const findButton = (tree, label) => {
      let found = null;
      walkTree(tree, (n) => {
        if (n?.props?.accessibilityLabel === label) found = n;
      });
      return found;
    };

    const countAutoTicks = (tree) => {
      let count = 0;
      walkTree(tree, (n) => {
        const typeName = typeof n?.type === "string" ? n.type : n?.type?.displayName;
        if (
          typeName === "Ionicons" &&
          n.props?.name === "checkmark-circle" &&
          typeof n.props?.accessibilityLabel === "string" &&
          n.props.accessibilityLabel.endsWith(" completed")
        ) {
          count += 1;
        }
      });
      return count;
    };

    const warmup = warmupMod.resolveWarmupForDaySlot(
      { workoutTitle: "Chest Workout", focus: "Chest", workoutKey: "chest", isRestDay: false },
      "Male",
    );
    let mainStartedCount = 0;
    let completedWarmupMins = 0;

    const baseProps = {
      warmup,
      memberGender: "Male",
      dark: false,
      dayContextLabel: "Today",
      drillSecondsOverride: 2,
      transitionSeconds: 60,
      onStartMainWorkout: () => {
        mainStartedCount += 1;
      },
      onWarmupComplete: (mins) => {
        completedWarmupMins = mins;
      },
    };

    // 1. Idle state exposes Start Warm-Up + manual Start Workout Now, 0 auto-ticks
    let tree = renderAndFlush(baseProps);
    const startWarmupBtn = findButton(tree, "Start Warm-Up");
    const instantWorkoutBtn = findButton(tree, "Start Workout Now");
    assert.ok(startWarmupBtn, "Should render Start Warm-Up button");
    assert.ok(instantWorkoutBtn, "Should render manual Start Workout Now button");
    assert.equal(countAutoTicks(tree), 0);

    // 2. Tap Start Warm-Up -> Drill 1 active (00:02) with Pause, Stop, and Start Workout controls
    startWarmupBtn.props.onPress();
    tree = renderAndFlush(baseProps);
    let texts = collectText(tree);
    assert.ok(texts.includes("DRILL 1 OF 4"));
    assert.ok(texts.includes("00:02"));
    assert.ok(findButton(tree, "Pause Warm-Up"), "Active warm-up must expose Pause control");
    assert.ok(findButton(tree, "Stop Warm-Up"), "Active warm-up must expose Stop control");
    assert.ok(findButton(tree, "Start Workout Now"), "Active warm-up must allow manual Start Workout Now");

    // 3. Tap Pause -> freezes countdown, shows PAUSED & Resume Warm-Up button
    findButton(tree, "Pause Warm-Up").props.onPress();
    tree = renderAndFlush(baseProps);
    texts = collectText(tree);
    assert.ok(texts.includes("PAUSED"), "Pausing must display PAUSED badge");
    assert.ok(texts.includes("Paused"), "Active drill row must display Paused while paused");
    assert.equal(activeIntervals.size, 0, "Timer interval must stop while paused");
    const resumeBtn = findButton(tree, "Resume Warm-Up");
    assert.ok(resumeBtn, "Paused warm-up must switch Pause button to Resume");

    // 4. Tap Resume -> restarts timer cleanly
    resumeBtn.props.onPress();
    tree = renderAndFlush(baseProps);
    assert.equal(activeIntervals.size, 1, "Resuming must restart 1-second timer");
    assert.ok(collectText(tree).includes("DRILL 1 OF 4"));

    // 5. Tick 2 seconds -> Drill 1 timer hits 00:00 -> AUTOMATIC green tick (✓) + 1-min (01:00) auto-next countdown!
    tree = tickSeconds(baseProps, 2);
    texts = collectText(tree);
    assert.equal(countAutoTicks(tree), 1, "Drill 1 must automatically show green tick mark when timer finishes");
    assert.ok(texts.includes("1/4"));
    assert.ok(texts.includes("NEXT IN 1 MIN"), "Should start 1-minute auto-next countdown");
    assert.ok(texts.includes("01:00"), "Auto-next countdown must start at 01:00");
    assert.ok(findButton(tree, "Start Next Warm-Up Now"), "Must allow skipping 1-min wait manually");

    // 6. Tap Stop Warm-Up -> stops timer cleanly back to idle while preserving Drill 1's automatic tick & offering Resume Warm-Up
    findButton(tree, "Stop Warm-Up").props.onPress();
    tree = renderAndFlush(baseProps);
    assert.equal(activeIntervals.size, 0, "Stopping must clear active timer");
    assert.equal(countAutoTicks(tree), 1, "Stopping must preserve completed drill ticks");
    assert.ok(findButton(tree, "Resume Warm-Up"), "Idle state with partial progress should show Resume Warm-Up");

    // 7. Tap Resume Warm-Up -> resumes cleanly on Drill 2 (00:02)
    findButton(tree, "Resume Warm-Up").props.onPress();
    tree = renderAndFlush(baseProps);
    assert.ok(collectText(tree).includes("DRILL 2 OF 4"));

    // 8. Complete Drill 2 via timer -> skip 1-min rest manually -> Drill 3 starts immediately
    tree = tickSeconds(baseProps, 2);
    assert.equal(countAutoTicks(tree), 2);
    findButton(tree, "Start Next Warm-Up Now").props.onPress();
    tree = renderAndFlush(baseProps);
    assert.ok(collectText(tree).includes("DRILL 3 OF 4"));

    // 9. Complete Drill 3 via timer -> let FULL 60-second (1-min) countdown expire -> Drill 4 auto-starts!
    tree = tickSeconds(baseProps, 2);
    assert.equal(countAutoTicks(tree), 3);
    assert.ok(collectText(tree).includes("01:00"));
    tree = tickSeconds(baseProps, 60);
    assert.ok(collectText(tree).includes("DRILL 4 OF 4"), "Drill 4 must start automatically after 1-minute countdown");

    // 10. Complete Drill 4 via timer -> ALL 4 drills auto-ticked, onWarmupComplete(7) called, 1-min main workout countdown starts!
    tree = tickSeconds(baseProps, 2);
    assert.equal(countAutoTicks(tree), 4, "All 4 drills must automatically show green tick marks");
    assert.equal(completedWarmupMins, 7, "Warm-up duration must be credited to Workout Goal");
    texts = collectText(tree);
    assert.ok(texts.includes("WARM-UP DONE ✓"));
    assert.ok(texts.includes("01:00"));
    assert.ok(texts.includes("Done"));

    // 11. Let 1-minute main workout countdown reach 00:00 -> automatically starts main workout!
    tree = tickSeconds(baseProps, 60);
    assert.equal(mainStartedCount, 1, "Main workout must auto-start after 1-minute countdown");

    // 12. Manual Start Workout Now button also works immediately from idle/completed state
    findButton(tree, "Start Workout Now").props.onPress();
    assert.equal(mainStartedCount, 2);

    // 13. When workoutCompleted=true -> ALL 4 warm-up drills automatically show green tick marks ✓ with zero checkboxes!
    cleanupAllEffects();
    const completedTree = renderAndFlush({ ...baseProps, workoutCompleted: true, defaultExpanded: true });
    const completedTexts = collectText(completedTree);
    assert.ok(completedTexts.includes("Done"));
    assert.ok(completedTexts.includes("Warm-up (7 min) completed"));
    assert.equal(countAutoTicks(completedTree), 4, "All 4 drills must auto-tick when main workout is completed");
  } finally {
    cleanupAllEffects();
    global.setInterval = origSetInterval;
    global.clearInterval = origClearInterval;
  }
});
