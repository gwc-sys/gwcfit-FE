const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const React = require("react");
const jsxRuntime = require("react/jsx-runtime");
const ts = require("typescript");

const mobileDir = path.resolve(__dirname, "..");
const uiDir = path.resolve(mobileDir, "..");
const srcDir = path.resolve(uiDir, "..");

function createHostComponent(name) {
  const Comp = (props) => React.createElement(name, props, props?.children);
  Comp.displayName = name;
  return Comp;
}

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.filter(Boolean).map(flattenStyle));
  }
  if (typeof style === "function") {
    return flattenStyle(style({ pressed: false }));
  }
  return typeof style === "object" ? style : {};
}

function getElementName(el) {
  if (!el || !el.type) return "";
  if (typeof el.type === "string") return el.type;
  return el.type.displayName || el.type.name || "";
}

function walkElements(node, visit) {
  if (node == null || typeof node === "boolean") return;
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  if (typeof node === "object" && "type" in node) {
    if (typeof node.type === "function" && !node.type.displayName) {
      walkElements(node.type(node.props), visit);
      return;
    }
    visit(node);
    if (node.props && "children" in node.props) {
      walkElements(node.props.children, visit);
    }
  }
}

function findAll(tree, predicate) {
  const out = [];
  walkElements(tree, (el) => {
    if (predicate(el)) out.push(el);
  });
  return out;
}

function collectText(node, out = []) {
  if (node == null || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectText(child, out);
    return out;
  }
  if (typeof node === "object" && "type" in node && typeof node.type === "function" && !node.type.displayName) {
    collectText(node.type(node.props), out);
    return out;
  }
  if (typeof node === "object" && node.props) {
    collectText(node.props.children, out);
  }
  return out;
}

function createHookRunner() {
  const hooks = [];
  let cursor = 0;
  const runtime = {
    ...React,
    useState(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) {
        hooks[idx] = typeof initial === "function" ? initial() : initial;
      }
      const setState = (updater) => {
        hooks[idx] = typeof updater === "function" ? updater(hooks[idx]) : updater;
      };
      return [hooks[idx], setState];
    },
    useMemo(factory) {
      return factory();
    },
    useCallback(fn) {
      return fn;
    },
    useEffect() {},
  };
  return {
    runtime,
    run(fn) {
      cursor = 0;
      return fn();
    },
  };
}

function createNativeMock({ width = 390, height = 844 } = {}) {
  const Pressable = (props) => {
    const resolvedStyle =
      typeof props?.style === "function" ? props.style({ pressed: false }) : props?.style;
    return React.createElement("Pressable", { ...props, style: resolvedStyle }, props?.children);
  };
  Pressable.displayName = "Pressable";

  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Image: createHostComponent("Image"),
    Platform: { OS: "ios", Version: "26.0", select: (o) => o.ios ?? o.default },
    Pressable,
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      flatten: flattenStyle,
    },
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width, height, fontScale: 1 }),
  };
}

function compileModule(filePath, resolveRequire) {
  const source = fs.readFileSync(filePath, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = { exports: {} };
  const fn = vm.runInThisContext(
    `(function(require, module, exports, __filename, __dirname) {\n${js}\n})`,
    { filename: filePath },
  );
  fn(resolveRequire, mod, mod.exports, filePath, path.dirname(filePath));
  return mod.exports;
}

function loadAssignedHelpers() {
  return compileModule(path.join(srcDir, "utils/assignedWorkoutPlans.ts"), () => ({}));
}

function loadWorkoutScreen({ isDark = false, width = 390 } = {}) {
  const runner = createHookRunner();
  const rn = createNativeMock({ width });
  const assignedHelpers = loadAssignedHelpers();
  const goalMetrics = compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), () => ({}));
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.includes("colors")) return colorsMod;
    return {};
  });

  const mod = compileModule(path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"), (id) => {
    if (id === "react") return runner.runtime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "react-native-safe-area-context") {
      return {
        SafeAreaView: createHostComponent("SafeAreaView"),
        useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
      };
    }
    if (id === "react-native-svg") {
      return {
        __esModule: true,
        default: createHostComponent("Svg"),
        Svg: createHostComponent("Svg"),
        Circle: createHostComponent("Circle"),
      };
    }
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("AppThemeProvider")) {
      return {
        useAppTheme: () => ({
          isDark,
          colors: isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors,
        }),
      };
    }
    if (id.includes("assignedWorkoutPlans")) return assignedHelpers;
    if (id.includes("workoutGoalMetrics")) return goalMetrics;
    if (id.includes("AdaptiveGlassSurface")) {
      return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
    }
    if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
    if (id.includes("theme/theme")) return themeMod;
    if (id.includes("web/pages/member/MemberWorkoutScreen")) {
      return {
        ButtonView: createHostComponent("ButtonView"),
        MetricView: createHostComponent("MetricView"),
        WorkoutCardView: createHostComponent("WorkoutCardView"),
        StateView: createHostComponent("StateView"),
      };
    }
    return {};
  });

  return { MemberWorkoutScreenView: mod.MemberWorkoutScreenView, runner, rn };
}

function loadWorkoutDetailScreen({ isDark = false } = {}) {
  const runner = createHookRunner();
  const rn = createNativeMock();
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.includes("colors")) return colorsMod;
    return {};
  });

  const stylesMod = compileModule(
    path.join(mobileDir, "styles/screens/member/MemberWorkoutDetailScreen.styles.ts"),
    (id) => {
      if (id === "react-native") return rn;
      if (id.includes("adaptPageStyles")) return { adaptPageStyles: (s) => s };
      if (id.includes("theme/theme")) return themeMod;
      return {};
    },
  );

  const viewMod = compileModule(
    path.join(mobileDir, "screens/member/MemberWorkoutDetailScreen.tsx"),
    (id) => {
      if (id === "react") return runner.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHostComponent("Svg"),
          Circle: createHostComponent("Circle"),
          Line: createHostComponent("Line"),
          Polyline: createHostComponent("Polyline"),
          Text: createHostComponent("SvgText"),
        };
      }
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ isDark, colors: activeColors }) };
      }
      if (id.includes("theme/theme")) return themeMod;
      if (id.includes("appAlert")) return { showAlert: () => {} };
      if (id.includes("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      return {};
    },
  );

  return { viewMod, styles: stylesMod.createStyles(activeColors), runner };
}

// ============================================================================
// 1. Pure Assigned Workout Helpers Tests
// ============================================================================

test("1. assignedWorkoutPlans extracts real flat backend sessions, deduplicates focus tag, and formats trainer & level", () => {
  const h = loadAssignedHelpers();

  // Exact shape returned by PulseFit backend /api/v1/member/workouts (flat workout.sessions!)
  const backendPlan = {
    workout_plan_uuid: "plan-back-1",
    workout_plan_name: "Back Workout",
    goal: "Back Workout",
    level: "first level",
    trainer_name: "Coach Rohit",
    completion_status: "completed",
    completed_workouts: 2,
    weekly_consistency: 40,
    trainer_notes: "Control every eccentric rep for 3 seconds.",
    today_workout: { name: "Lat Pulldown", sets: 4, reps: "10-12", equipment: "Cable", rest: "60s" },
    sessions: [
      { name: "Lat Pulldown", sets: 4, reps: "10-12", equipment: "Cable", rest: "60s" },
      { name: "Seated Cable Row", sets: 3, reps: 12, equipment: "Cable", rest: "75s" },
      { name: "Face Pull", sets: 3, reps: 15, equipment: "Rope" },
    ],
    weekly_plan: [],
  };

  const meta = h.buildAssignedWorkoutMeta(backendPlan);

  assert.equal(meta.planName, "Back Workout");
  assert.equal(meta.focusTag, null, "Duplicate focusTag matching planName must be suppressed");
  assert.equal(meta.levelLabel, "First Level", "Raw lowercase level must be title-cased");
  assert.equal(meta.trainerLabel, "Assigned by Coach Rohit", "Must never produce 'Trainer Coach Rohit'");
  assert.equal(meta.isCompleted, true);
  assert.equal(meta.statusLabel, "Completed");
  assert.equal(meta.totalExercises, 3, "Must extract all 3 flat session exercises");
  assert.equal(meta.totalSets, 10);
  assert.equal(meta.durationMins, 24);
  assert.equal(meta.durationIsEstimated, true);
  assert.equal(meta.exercises[0].name, "Lat Pulldown");
  assert.equal(meta.exercises[0].setsRepsCompact, "4 × 10-12");
  assert.equal(meta.exercises[0].restText, "60s rest");
  assert.equal(meta.trainerNotes, "Control every eccentric rep for 3 seconds.");

  // Distinct goal & bare trainer name
  const distinctMeta = h.buildAssignedWorkoutMeta({
    workout_plan_uuid: "plan-push-2",
    workout_plan_name: "Upper Push Day",
    goal: "hypertrophy",
    level: "HIIT advanced",
    trainer_name: "Vikram",
    completion_status: "assigned",
    completed_workouts: 0,
    weekly_consistency: 0,
    today_workout: {
      duration_minutes: 50,
      exercises: [{ name: "Incline Press", sets: 4, reps: 8 }],
    },
    sessions: [],
    weekly_plan: [],
  });
  assert.equal(distinctMeta.focusTag, "Hypertrophy");
  assert.equal(distinctMeta.levelLabel, "HIIT Advanced");
  assert.equal(distinctMeta.trainerLabel, "Assigned by Coach Vikram");
  assert.equal(distinctMeta.durationMins, 50);
  assert.equal(distinctMeta.durationIsEstimated, false);
});

// ============================================================================
// 2. Mobile Assigned Plans UI/UX Rendering & Interactions
// ============================================================================

test("2. MemberWorkoutScreenView renders clean deduplicated Assigned Plans, interactive exercise drill-down, Show All toggle, and semantic icons", () => {
  const { MemberWorkoutScreenView, runner } = loadWorkoutScreen({ isDark: false });
  const navCalls = [];

  const model = {
    kind: "view1",
    props: {
      query: { isLoading: false, isRefetching: false, refetch: () => {} },
      classesQuery: { isLoading: false, isRefetching: false, refetch: () => {} },
      completed: 2,
      consistency: 40,
      calories: 360,
      duration: 90,
      workouts: [
        {
          workout_plan_uuid: "plan-back-1",
          workout_plan_name: "Back Workout",
          goal: "Back Workout",
          level: "first level",
          trainer_name: "Coach Rohit",
          completion_status: "pending",
          completed_workouts: 1,
          weekly_consistency: 40,
          trainer_notes: "Focus on shoulder retraction.",
          sessions: [
            { name: "Lat Pulldown", sets: 4, reps: 10, equipment: "Cable", rest: "60s" },
            { name: "Barbell Row", sets: 4, reps: 8, equipment: "Barbell", rest: "90s" },
            { name: "Seated Cable Row", sets: 3, reps: 12, equipment: "Cable" },
            { name: "Single Arm DB Row", sets: 3, reps: 12, equipment: "Dumbbell" },
            { name: "Face Pull", sets: 3, reps: 15, equipment: "Rope" },
            { name: "Back Extension", sets: 3, reps: 15 },
          ],
          weekly_plan: [],
        },
        {
          workout_plan_uuid: "plan-legs-2",
          workout_plan_name: "Leg Strength",
          goal: "Lower Body",
          level: "intermediate",
          trainer_name: "Trainer Rohit",
          completion_status: "completed",
          completed_workouts: 4,
          weekly_consistency: 90,
          sessions: [{ name: "Back Squat", sets: 4, reps: 6 }],
          weekly_plan: [],
        },
      ],
      classes: [],
      profile: { full_name: "Mahesh Member" },
      unreadNotifications: [],
      navigation: { navigate: (route, params) => navCalls.push({ route, params }) },
    },
  };

  let tree = runner.run(() => MemberWorkoutScreenView({ model }));
  let texts = collectText(tree);

  // Clean minimal header: workout name + compact essential stats (no badge soup or verbose coach note)
  assert.ok(texts.includes("Back Workout"), "Plan title should render cleanly");
  assert.ok(!texts.includes("Back Workout • first level"), "Raw level must NOT be jammed into plan title");
  assert.ok(!texts.includes("First Level"), "Redundant level pill must NOT clutter the workout card");
  assert.ok(!texts.includes("Assigned"), "Redundant pending Assigned pill must NOT clutter the workout card");
  assert.ok(texts.includes("Coach Rohit"), "Custom trainer attribution should stay compact and clean");
  assert.equal(texts.filter((t) => t === "Back Workout").length, 1, "Back Workout must not duplicate as both pill and title");
  assert.ok(texts.includes("6 exercises"), "Essential inline metadata should report all 6 exercises from flat sessions");
  assert.ok(texts.includes("20 sets"), "Essential inline metadata should report total sets");
  assert.ok(!texts.includes("Focus on shoulder retraction."), "Verbose coach note callout must NOT clutter the main workout card");

  // Pending plan uses numbered badges (1..4), NOT fake completed checkmarks
  assert.ok(texts.includes("Lat Pulldown"));
  assert.ok(texts.includes("Single Arm DB Row"));
  assert.ok(!texts.includes("Face Pull"), "5th exercise should stay folded behind Show All button initially");
  const greenCheckmarksInList = findAll(
    tree,
    (el) => getElementName(el) === "Ionicons" && el.props.name === "checkmark" && el.props.color === "#34C759",
  );
  assert.equal(greenCheckmarksInList.length, 0, "Pending exercises must NOT display fake green checkmarks");

  // Tapping an exercise row navigates directly to MemberExerciseDetail
  const exRow = findAll(tree, (el) => el.props?.accessibilityLabel === "Open Barbell Row exercise guide")[0];
  assert.ok(exRow, "Exercise row should be tappable with accessible label");
  exRow.props.onPress();
  assert.deepEqual(navCalls.at(-1), {
    route: "MemberExerciseDetail",
    params: { workoutPlanUuid: "plan-back-1", exerciseIndex: 1 },
  });

  // Tapping "Show all 6 exercises" expands full list
  const showAllBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Show all 6 exercises")[0];
  assert.ok(showAllBtn);
  showAllBtn.props.onPress();
  tree = runner.run(() => MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("Face Pull"));
  assert.ok(texts.includes("Back Extension"));

  // Compact card 2 has >= 44pt Start button and expands on tap
  const compactStart = findAll(tree, (el) => el.props?.accessibilityLabel === "Start Leg Strength")[0];
  assert.ok(compactStart);
  assert.ok(flattenStyle(compactStart.props.style).minHeight >= 44, "Compact start button must meet 44pt HIG target");
  let stopped = false;
  compactStart.props.onPress({ stopPropagation: () => { stopped = true; } });
  assert.equal(stopped, true, "Tapping compact Start must stop propagation so card does not expand");
  assert.deepEqual(navCalls.at(-1), {
    route: "MemberWorkoutSession",
    params: { workoutPlanUuid: "plan-legs-2" },
  });

  // Filter to Done -> shows only Leg Strength; filter to Active -> shows only Back Workout
  const doneFilter = findAll(tree, (el) => el.props?.accessibilityLabel === "Filter plans Done")[0];
  assert.ok(doneFilter);
  doneFilter.props.onPress();
  tree = runner.run(() => MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("Leg Strength"));
  assert.ok(!texts.includes("Lat Pulldown"));

  // Collapsing the expanded card works cleanly
  const collapseBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Collapse Leg Strength")[0];
  assert.ok(collapseBtn);
  collapseBtn.props.onPress();
  tree = runner.run(() => MemberWorkoutScreenView({ model }));
  const expandBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Expand Leg Strength")[0];
  assert.ok(expandBtn, "Collapsed plan should switch to compact expandable card");

  // Single SVG ring invariant stays intact (no extra SVGs inside Assigned Plans cards)
  assert.equal(findAll(tree, (el) => getElementName(el) === "Svg").length, 1);
});

// ============================================================================
// 3. MemberWorkoutDetailScreen Mobile Layout & UX Tests
// ============================================================================

test("3. MemberWorkoutDetailScreenView fixes mobile layout, removes broken emojis, and supports Repeat Workout", () => {
  for (const isDark of [false, true]) {
    const { viewMod, styles, runner } = loadWorkoutDetailScreen({ isDark });
    const navCalls = [];

    const Action = (p) => viewMod.ActionView({ model: { kind: "view1", props: { ...p, s: styles } } });
    const Panel = (p) => viewMod.PanelView({ model: { kind: "view1", props: { ...p, s: styles } } });
    const Tip = (p) => viewMod.TipView({ model: { kind: "view1", props: { ...p, s: styles } } });
    const Tips = () => viewMod.TipsView({ model: { kind: "view1", props: { Panel, s: styles, Tip } } });

    const tree = runner.run(() =>
      viewMod.MemberWorkoutDetailScreenView({
        model: {
          kind: "view3",
          props: {
            s: styles,
            query: { isRefetching: false, refetch: () => {} },
            navigation: { goBack: () => {}, navigate: (r, p) => navCalls.push({ r, p }) },
            workout: {
              workout_plan_uuid: "plan-back-1",
              workout_plan_name: "Back Workout",
              goal: "Back",
              level: "First Level",
              gym_name: "PulseFit",
              trainer_name: "Coach Rohit",
              completed_workouts: 3,
              missed_workouts: 0,
              weekly_consistency: 75,
            },
            Action,
            planStatus: () => "Completed",
            stacked: true,
            heroImage: 1,
            exercises: [{ name: "Lat Pulldown", group: "Back", sets: 4, reps: "10", rest: "60s", equipment: "Cable" }],
            Info: () => null,
            duration: 32,
            focus: "Back",
            equipment: "Cable",
            setTab: () => {},
            tab: "plan",
            ExercisePanel: () => null,
            Panel,
            muscleImages: { back: 1 },
            muscleKey: "back",
            Summary: () => null,
            totalSets: 4,
            totalRepsLow: 40,
            Tips,
            ProgressChart: () => null,
          },
        },
      }),
    );

    const allText = collectText(tree).join(" ");
    assert.ok(!allText.includes("♧"), "Broken playing-card emoji ♧ must be removed");
    assert.ok(!allText.includes("♙"), "Broken chess pawn emoji ♙ must be removed");

    // Completed plan allows Repeat Workout instead of dead button
    const repeatAction = findAll(tree, (el) => el.props?.accessibilityLabel === "Repeat Workout")[0];
    assert.ok(repeatAction, "Completed workout detail must expose actionable Repeat Workout button");
    repeatAction.props.onPress();
    assert.deepEqual(navCalls.at(-1), {
      r: "MemberWorkoutSession",
      p: { workoutPlanUuid: "plan-back-1", exerciseIndex: 0 },
    });

    // Horizontal ScrollView for mobile tabs prevents awkward wrapping
    const horizontalTabs = findAll(tree, (el) => getElementName(el) === "ScrollView" && el.props.horizontal === true);
    assert.ok(horizontalTabs.length >= 1, "Tabs should use horizontal ScrollView on mobile");

    // Theme background adapts cleanly
    assert.equal(styles.screen.backgroundColor, isDark ? "#000000" : "#F2F2F7");
    assert.equal(styles.panel.backgroundColor, isDark ? "#1C1C1E" : "#FFFFFF");
  }
});
