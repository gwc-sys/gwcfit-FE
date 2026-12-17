const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const React = require("react");
const jsxRuntime = require("react/jsx-runtime");
const ts = require("typescript");

const mobileDir = path.resolve(__dirname, "..");
const srcDir = path.resolve(mobileDir, "../..");

function createHostComponent(name) {
  const Comp = (props) => React.createElement(name, props, props?.children);
  Comp.displayName = name;
  return Comp;
}

function createHookRunner() {
  const hooks = [];
  const cleanups = [];
  let cursor = 0;

  function depsChanged(prevDeps, nextDeps) {
    if (!prevDeps || !nextDeps) return true;
    if (prevDeps.length !== nextDeps.length) return true;
    for (let i = 0; i < prevDeps.length; i += 1) {
      if (!Object.is(prevDeps[i], nextDeps[i])) return true;
    }
    return false;
  }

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
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) {
        hooks[idx] = { current: initial };
      }
      return hooks[idx];
    },
    useMemo(factory, deps) {
      const idx = cursor++;
      const existing = hooks[idx];
      if (!existing || depsChanged(existing.deps, deps)) {
        hooks[idx] = { value: factory(), deps };
      }
      return hooks[idx].value;
    },
    useCallback(fn, deps) {
      const idx = cursor++;
      const existing = hooks[idx];
      if (!existing || depsChanged(existing.deps, deps)) {
        hooks[idx] = { fn, deps };
      }
      return hooks[idx].fn;
    },
    useEffect(effect, deps) {
      const idx = cursor++;
      const existing = hooks[idx];
      if (!existing || depsChanged(existing.deps, deps)) {
        if (typeof cleanups[idx] === "function") {
          cleanups[idx]();
        }
        hooks[idx] = { deps };
        const maybeCleanup = effect();
        cleanups[idx] = typeof maybeCleanup === "function" ? maybeCleanup : null;
      }
    },
  };

  function run(fn) {
    cursor = 0;
    return fn();
  }

  function unmount() {
    for (const cleanup of cleanups) {
      if (typeof cleanup === "function") cleanup();
    }
    hooks.length = 0;
    cleanups.length = 0;
  }

  return { runtime, run, unmount };
}

function flushMicrotasks() {
  return new Promise((resolve) => setImmediate(resolve));
}

function createNativeMock(overrides = {}) {
  const os = overrides.os ?? "ios";
  const width = overrides.width ?? 390;
  const height = overrides.height ?? 844;
  const rn = {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Image: createHostComponent("Image"),
    Platform: { OS: os, Version: "26.0", select: (obj) => obj[os] ?? obj.default },
    Pressable: createHostComponent("Pressable"),
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (styles) => styles,
      hairlineWidth: 0.5,
      flatten: (val) =>
        Array.isArray(val)
          ? Object.assign({}, ...val.filter(Boolean).map((v) => rn.StyleSheet.flatten(v)))
          : val || {},
    },
    Modal: createHostComponent("Modal"),
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width, height }),
  };
  return rn;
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

function renderTree(node) {
  if (node == null || typeof node === "boolean") return null;
  if (typeof node === "string" || typeof node === "number") return node;
  if (Array.isArray(node)) return node.map(renderTree);
  if (typeof node.type === "function") {
    return renderTree(node.type(node.props || {}));
  }
  const props = node.props ? { ...node.props } : {};
  if (props.children !== undefined) {
    props.children = renderTree(props.children);
  }
  return { type: node.type, props };
}

function collectNodes(tree, predicate, out = []) {
  if (tree == null || typeof tree !== "object") return out;
  if (Array.isArray(tree)) {
    for (const item of tree) collectNodes(item, predicate, out);
    return out;
  }
  if (predicate(tree)) out.push(tree);
  if (tree.props && tree.props.children !== undefined) {
    collectNodes(tree.props.children, predicate, out);
  }
  return out;
}

function collectText(tree) {
  if (tree == null || typeof tree === "boolean") return "";
  if (typeof tree === "string" || typeof tree === "number") return String(tree);
  if (Array.isArray(tree)) return tree.map(collectText).filter(Boolean).join(" ");
  if (tree.props && tree.props.children !== undefined) {
    if (tree.type === "Text" && Array.isArray(tree.props.children)) {
      return tree.props.children.map(collectText).join("");
    }
    return collectText(tree.props.children);
  }
  return "";
}

function flattenStyle(style) {
  if (!style) return {};
  if (Array.isArray(style)) {
    return Object.assign({}, ...style.filter(Boolean).map(flattenStyle));
  }
  return style;
}

function loadDailyGoalMetrics() {
  const filePath = path.join(srcDir, "utils/dailyGoalMetrics.ts");
  return compileModule(filePath, (id) => require(id));
}

function loadMobileTheme(rn) {
  const colorsModule = compileModule(path.join(srcDir, "theme/colors.ts"), (id) => {
    if (id === "react-native") return rn;
    return require(id);
  });
  return compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.endsWith("theme/colors")) return colorsModule;
    return require(id);
  });
}

function loadMobileSummaryView(options = {}) {
  const { isDark = false, width = 390, height = 844, reactRuntime = React } = options;
  const rn = createNativeMock({ width, height });
  const dailyGoalMetrics = loadDailyGoalMetrics();
  const membershipExpiry = compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), () => ({}));
  const mobileTheme = loadMobileTheme(rn);

  const viewFile = path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx");
  return compileModule(viewFile, (id) => {
    if (id === "react") return reactRuntime;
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
    if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
    if (id.endsWith("AppThemeProvider")) return { useAppTheme: () => ({ isDark }) };
    if (id.endsWith("dailyGoalMetrics")) return dailyGoalMetrics;
    if (id.endsWith("membershipExpiry")) return membershipExpiry;
    if (id.endsWith("AdaptiveGlassSurface")) {
      return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
    }
    if (id.endsWith("NativePressable")) return { Pressable: createHostComponent("Pressable") };
    if (id.endsWith("PermissionsOnboardingModal")) {
      return { PermissionsOnboardingModal: createHostComponent("PermissionsOnboardingModal") };
    }
    if (id.endsWith("theme/theme")) return mobileTheme;
    if (id.includes("web/pages/member/")) {
      return {
        PanelView: createHostComponent("PanelView"),
        StatTileView: createHostComponent("StatTileView"),
        QuickActionTileView: createHostComponent("QuickActionTileView"),
        StatusPillView: createHostComponent("StatusPillView"),
        ScheduleRowView: createHostComponent("ScheduleRowView"),
        ProgressCircleView: createHostComponent("ProgressCircleView"),
        DashboardStateView: createHostComponent("DashboardStateView"),
      };
    }
    if (id.endsWith(".png")) return 1;
    throw new Error(`Unexpected import in MemberDashboardScreen mobile view: ${id}`);
  });
}

function buildSampleModelProps(overrides = {}) {
  return {
    dailyActivity: {
      steps: 5282,
      distance_km: 3.46,
      calories_completed: 123,
      calories_target: 180,
      activity_date: "2026-11-23",
    },
    todayCalories: 123,
    isRefreshing: false,
    refreshAll: () => {},
    memberName: "Aarav Sharma",
    navigateTo: () => {},
    unreadNotifications: [],
    completedWorkouts: 2,
    formatNumber: (n) => new Intl.NumberFormat("en-US").format(n),
    monthlyCalories: 1200,
    workouts: [
      {
        id: "w1",
        workout_plan_name: "Upper Body Strength",
        trainer_name: "Vikram Desai",
        starts_at: "2026-11-23T08:00:00Z",
        completed_workouts: 2,
        today_workout: { duration_minutes: 30 },
      },
    ],
    trainer: { trainer_name: "Vikram Desai", specialization: "Strength" },
    meals: [{ meal_plan_name: "Lean Protein Bowl", calories: 580 }],
    todayWorkout: {
      workout_plan_name: "Upper Body Strength",
      trainer_name: "Vikram Desai",
      starts_at: "2026-11-23T08:00:00Z",
      completion_status: "completed",
      today_workout: { duration_minutes: 30 },
    },
    todayMeal: { meal_plan_name: "Lean Protein Bowl", calories: 580 },
    upcomingClass: { class_name: "HIIT Cardio", time: "06:30 PM", class_type: "Cardio" },
    workoutDone: true,
    sensorSteps: 5282,
    ...overrides,
  };
}

// ============================================================================
// UNIT TESTS — dailyGoalMetrics.ts
// ============================================================================

test("Unit 1: computeDailyGoalSummary calculates exact single-ring state for Steps, Distance, and Workout", () => {
  const m = loadDailyGoalMetrics();
  const input = {
    sensorSteps: 5282,
    dailyActivity: { steps: 5282, distance_km: 3.46, calories_completed: 123 },
    todayCalories: 123,
    todayWorkout: { today_workout: { duration_minutes: 30 }, completion_status: "completed" },
    workoutDone: true,
  };

  // 1) Steps selected
  const stepsSummary = m.computeDailyGoalSummary(input, "steps");
  assert.equal(stepsSummary.activeRing.metric, "steps");
  assert.equal(stepsSummary.activeRing.accentColor, "#E91E63");
  assert.equal(stepsSummary.activeRing.shortLabel, "STEPS");
  assert.equal(stepsSummary.activeRing.formattedCurrent, "5,282");
  assert.equal(stepsSummary.activeRing.formattedTarget, "10,000");
  assert.equal(stepsSummary.activeRing.percent, 53);
  assert.equal(stepsSummary.activeRing.isComplete, false);
  assert.equal(stepsSummary.activeRing.remainingText, "4,718 steps to daily goal");
  assert.equal(stepsSummary.stepsPercent, 53);
  assert.equal(stepsSummary.distanceKmDisplay, "3.46");
  assert.equal(stepsSummary.distanceGoalKm, 6.5);
  assert.equal(stepsSummary.distancePercent, 53);

  // 2) Distance selected
  const distanceSummary = m.computeDailyGoalSummary(input, "distance");
  assert.equal(distanceSummary.activeRing.metric, "distance");
  assert.equal(distanceSummary.activeRing.accentColor, "#007AFF");
  assert.equal(distanceSummary.activeRing.shortLabel, "DISTANCE");
  assert.equal(distanceSummary.activeRing.formattedCurrent, "3.46");
  assert.equal(distanceSummary.activeRing.formattedTarget, "6.5");
  assert.equal(distanceSummary.activeRing.unit, "km");
  assert.equal(distanceSummary.activeRing.percent, 53);
  assert.equal(distanceSummary.activeRing.remainingText, "3.04 km to daily goal");

  // 3) Workout selected
  const workoutSummary = m.computeDailyGoalSummary(input, "workout");
  assert.equal(workoutSummary.activeRing.metric, "workout");
  assert.equal(workoutSummary.activeRing.accentColor, "#34C759");
  assert.equal(workoutSummary.activeRing.shortLabel, "WORKOUT");
  assert.equal(workoutSummary.activeRing.formattedCurrent, "30");
  assert.equal(workoutSummary.activeRing.formattedTarget, "30");
  assert.equal(workoutSummary.activeRing.unit, "min");
  assert.equal(workoutSummary.activeRing.percent, 100);
  assert.equal(workoutSummary.activeRing.isComplete, true);
  assert.equal(workoutSummary.activeRing.remainingText, "Daily workout goal reached!");
  assert.equal(workoutSummary.activeCalories, 123);
});

test("Unit 2: computeDailyGoalSummary handles zero data accurately (0% bars, no fake defaults) and completion >100%", () => {
  const m = loadDailyGoalMetrics();

  // Zero-state
  const zeroSummary = m.computeDailyGoalSummary({}, "steps");
  assert.equal(zeroSummary.stepsCount, 0);
  assert.equal(zeroSummary.stepsPercent, 0);
  assert.equal(zeroSummary.stepsBarPercent, 0);
  assert.equal(zeroSummary.distanceKm, 0);
  assert.equal(zeroSummary.distanceKmDisplay, "0.00");
  assert.equal(zeroSummary.distancePercent, 0);
  assert.equal(zeroSummary.distanceBarPercent, 0);
  assert.equal(zeroSummary.workoutMinutes, 0);
  assert.equal(zeroSummary.activeCalories, 0);
  assert.equal(zeroSummary.activeRing.ringFillPercent, 0);
  assert.equal(zeroSummary.activeRing.isComplete, false);

  // Over-achievement (>100% caps visual ringFillPercent at 100 while preserving real percentage)
  const exceededSummary = m.computeDailyGoalSummary(
    { sensorSteps: 12500, dailyActivity: { distance_km: 8.2 } },
    "steps",
    { steps: 10000, distanceKm: 5, workoutMinutes: 30 },
  );
  assert.equal(exceededSummary.activeRing.percent, 125);
  assert.equal(exceededSummary.activeRing.ringFillPercent, 100);
  assert.equal(exceededSummary.activeRing.isComplete, true);
  assert.equal(exceededSummary.activeRing.remainingText, "Daily steps goal reached!");
  assert.equal(exceededSummary.distancePercent, 164);
  assert.equal(exceededSummary.distanceBarPercent, 100);
});

test("Unit 3: preference sanitizers, storage keys, and parseDailyGoalPreference resist invalid/corrupted input", () => {
  const m = loadDailyGoalMetrics();

  assert.equal(m.sanitizeDailyGoalMetric("steps"), "steps");
  assert.equal(m.sanitizeDailyGoalMetric("distance"), "distance");
  assert.equal(m.sanitizeDailyGoalMetric("workout"), "workout");
  assert.equal(m.sanitizeDailyGoalMetric("calories"), "steps");
  assert.equal(m.sanitizeDailyGoalMetric(null), "steps");

  // Clamping & fallback to defaults
  assert.equal(m.sanitizeDailyGoalTarget("steps", -500), 10000);
  assert.equal(m.sanitizeDailyGoalTarget("steps", 200), 1000);
  assert.equal(m.sanitizeDailyGoalTarget("steps", 250000), 100000);
  assert.equal(m.sanitizeDailyGoalTarget("distance", 0), 6.5);
  assert.equal(m.sanitizeDailyGoalTarget("distance", 0.1), 0.5);
  assert.equal(m.sanitizeDailyGoalTarget("distance", 99), 50);
  assert.equal(m.sanitizeDailyGoalTarget("workout", Number.NaN), 30);
  assert.equal(m.sanitizeDailyGoalTarget("workout", 5), 10);
  assert.equal(m.sanitizeDailyGoalTarget("workout", 500), 240);

  // Storage key sanitization
  assert.equal(m.getDailyGoalStorageKey("user-42"), "daily-goal-pref-user-42");
  assert.equal(m.getDailyGoalStorageKey("usr/a:b@c"), "daily-goal-pref-usr_a_b_c");
  assert.equal(m.getDailyGoalStorageKey(null), "daily-goal-pref-member");

  // Corrupted / valid JSON parsing
  assert.deepEqual(m.parseDailyGoalPreference(null), m.DEFAULT_DAILY_GOAL_PREFERENCE);
  assert.deepEqual(m.parseDailyGoalPreference("{bad-json"), m.DEFAULT_DAILY_GOAL_PREFERENCE);
  assert.deepEqual(
    m.parseDailyGoalPreference(
      JSON.stringify({
        metric: "distance",
        targets: { steps: 8000, distanceKm: 5, workoutMinutes: 45 },
      }),
    ),
    {
      metric: "distance",
      targets: { steps: 8000, distanceKm: 5, workoutMinutes: 45, caloriesKcal: 300 },
    },
  );
});

// ============================================================================
// UNIT TESTS — MemberDashboardScreenView UI (Single Ring + Fixed Bottom Cards)
// ============================================================================

test("Unit 4: MemberDashboardScreenView renders ONE single Daily Goal ring (2 SVG Circles) instead of 3 concentric rings", () => {
  const hooks = createHookRunner();
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: hooks.runtime,
  });

  const tree = renderTree(
    hooks.run(() =>
      MemberDashboardScreenView({
        model: { kind: "view1", props: buildSampleModelProps() },
      }),
    ),
  );

  const svgs = collectNodes(tree, (n) => n.type === "Svg");
  const circles = collectNodes(tree, (n) => n.type === "Circle");
  assert.equal(svgs.length, 1, "Summary page should render exactly 1 Activity Ring SVG");
  assert.equal(
    circles.length,
    2,
    "Single Daily Goal ring must render exactly 2 SVG Circles (1 track + 1 active arc), not 6 from 3 rings",
  );
  assert.equal(circles[1].props.stroke, "#E91E63", "Default Steps ring arc should use PulseFit pink #E91E63");

  const text = collectText(tree);
  assert.ok(text.includes("DAILY ACTIVE GOAL"));
  assert.ok(text.includes("53%"));
  assert.ok(text.includes("STEPS"));
  assert.ok(text.includes("5,282"));
  assert.ok(text.includes("/ 10,000 steps"));
  assert.ok(!text.includes("Summary"), "Summary heading below date should be removed");
  assert.ok(!text.includes("Re-animate"), "Re-animate button should be removed");
  assert.ok(!text.includes("Celebrate"), "Celebrate button should be removed");
  assert.ok(!text.includes("Synced "), "Synced timestamp strip should be removed from mobile Summary UI");
  assert.ok(!text.includes("Tracking steps for today's goal"), "Tracking footer copy should be removed");
  assert.ok(!text.includes("On track to close all 3 rings"), "Legacy 3-ring copy should be removed");
});

test("Unit 5: Member switches single ring across Steps, Distance, and Workout — strictly 1 active at a time", () => {
  const hooks = createHookRunner();
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: hooks.runtime,
  });

  const render = () =>
    renderTree(
      hooks.run(() =>
        MemberDashboardScreenView({
          model: { kind: "view1", props: buildSampleModelProps() },
        }),
      ),
    );

  // Initial state: Steps selected
  let tree = render();
  let tabs = collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityRole === "tab");
  assert.equal(tabs.length, 3, "Selector must provide exactly 3 options: Steps, Distance, Workout");
  assert.deepEqual(
    tabs.map((t) => t.props.accessibilityLabel),
    ["Daily goal Steps", "Daily goal Distance", "Daily goal Workout"],
  );
  assert.deepEqual(
    tabs.map((t) => Boolean(t.props.accessibilityState?.selected)),
    [true, false, false],
  );

  // Tap Distance tab
  tabs[1].props.onPress();
  tree = render();
  tabs = collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityRole === "tab");
  assert.deepEqual(
    tabs.map((t) => Boolean(t.props.accessibilityState?.selected)),
    [false, true, false],
    "Only Distance tab should be active after tapping Distance",
  );
  let circles = collectNodes(tree, (n) => n.type === "Circle");
  assert.equal(circles.length, 2);
  assert.equal(circles[1].props.stroke, "#007AFF", "Distance ring arc must switch to #007AFF");
  let text = collectText(tree);
  assert.ok(text.includes("Distance Goal"));
  assert.ok(text.includes("3.46"));
  assert.ok(text.includes("/ 6.5 km"));

  // Tap Workout tab
  tabs[2].props.onPress();
  tree = render();
  tabs = collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityRole === "tab");
  assert.deepEqual(
    tabs.map((t) => Boolean(t.props.accessibilityState?.selected)),
    [false, false, true],
    "Only Workout tab should be active after tapping Workout",
  );
  circles = collectNodes(tree, (n) => n.type === "Circle");
  assert.equal(circles.length, 2);
  assert.equal(circles[1].props.stroke, "#34C759", "Workout ring arc must switch to #34C759");
  text = collectText(tree);
  assert.ok(text.includes("Workout Goal"));
  assert.ok(text.includes("100%"));
  assert.ok(text.includes("/ 30 min"));
  assert.ok(text.includes("Daily workout goal reached!"));
  assert.ok(!text.includes("Daily workout goal closed!"));
  assert.ok(!text.includes("Celebrate"));
});

test("Unit 6: Fixed Steps & Distance Today Goal cards sit directly BELOW the ring card and ABOVE Quick Actions", () => {
  const hooks = createHookRunner();
  const navCalls = [];
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: hooks.runtime,
  });

  const render = () =>
    renderTree(
      hooks.run(() =>
        MemberDashboardScreenView({
          model: {
            kind: "view1",
            props: buildSampleModelProps({
              navigateTo: (route, params) => navCalls.push({ route, params }),
            }),
          },
        }),
      ),
    );

  let tree = render();

  // Inspect direct children order inside ScrollView
  const scrollView = collectNodes(tree, (n) => n.type === "ScrollView")[0];
  assert.ok(scrollView, "ScrollView should exist");
  const sections = (Array.isArray(scrollView.props.children)
    ? scrollView.props.children
    : [scrollView.props.children]
  ).filter(Boolean);

  const ringCardIndex = sections.findIndex((child) => collectText(child).includes("DAILY ACTIVE GOAL"));
  const stepsAndDistanceRowIndex = sections.findIndex((child) => {
    const t = collectText(child);
    return t.includes("Goal: 10,000") && t.includes("Goal: 6.5 km");
  });
  const quickActionsIndex = sections.findIndex((child) => collectText(child).includes("Start\nWorkout"));

  assert.ok(ringCardIndex >= 0, "Daily Active Goal ring card must be present");
  assert.equal(
    stepsAndDistanceRowIndex,
    ringCardIndex + 1,
    "Fixed Steps & Distance Today's Goal row must be IMMEDIATELY below the Daily Goal ring card",
  );
  assert.ok(
    quickActionsIndex > stepsAndDistanceRowIndex,
    "Quick Actions row must appear AFTER the fixed Steps & Distance cards",
  );

  // Verify fixed card texts (both have explicit Today's Goal + % of today's goal, no Flights climbed)
  const duoText = collectText(sections[stepsAndDistanceRowIndex]);
  assert.ok(duoText.includes("Steps"));
  assert.ok(duoText.includes("Goal: 10,000"));
  assert.ok(duoText.includes("5,282"));
  assert.ok(duoText.includes("53% of today's goal"));
  assert.ok(duoText.includes("Distance"));
  assert.ok(duoText.includes("Goal: 6.5 km"));
  assert.ok(duoText.includes("3.46"));
  assert.ok(duoText.includes("km"));
  assert.ok(!duoText.includes("Flights climbed"), "Fixed Distance card must show today's goal % instead of Flights climbed");

  // Tapping inactive Distance card switches ring to Distance (without navigating away)
  const distanceCard = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Open Goals and Activity from Distance",
  )[0];
  distanceCard.props.onPress();
  assert.equal(navCalls.length, 0, "Tapping inactive Distance card should focus it on the ring first");

  tree = render();
  assert.ok(collectText(tree).includes("Distance Goal"));

  // Tapping already-active Distance card navigates to MemberGoals
  const activeDistanceCard = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Open Goals and Activity from Distance",
  )[0];
  activeDistanceCard.props.onPress();
  assert.equal(navCalls.length, 1);
  assert.equal(navCalls[0].route, "MemberGoals");
});

test("Unit 7: Inline 'Set Goal' preset editor updates both the single ring and fixed Steps/Distance cards", () => {
  const hooks = createHookRunner();
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: hooks.runtime,
  });

  const render = () =>
    renderTree(
      hooks.run(() =>
        MemberDashboardScreenView({
          model: { kind: "view1", props: buildSampleModelProps() },
        }),
      ),
    );

  let tree = render();
  const editGoalBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Edit daily goal",
  )[0];
  assert.ok(editGoalBtn, "Edit daily goal button should exist");
  editGoalBtn.props.onPress();

  // Editor opens with Steps presets
  tree = render();
  assert.ok(collectText(tree).includes("Today's Steps Target"));
  const preset8k = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Set Steps goal to 8k",
  )[0];
  assert.ok(preset8k, "8k steps preset chip should exist");
  preset8k.props.onPress();

  tree = render();
  const text = collectText(tree);
  assert.ok(text.includes("/ 8,000 steps"), "Single ring target must update to 8,000 steps");
  assert.ok(text.includes("Goal: 8,000"), "Fixed bottom Steps card must also update to Goal: 8,000");
  assert.ok(text.includes("66% of today's goal"), "5,282 / 8,000 = 66% must recalculate immediately");
});

test("Unit 8: Summary screen adapts cleanly between Light Mode (#F2F2F7/#FFFFFF) and Dark Mode (#000000/#1C1C1E)", () => {
  const lightHooks = createHookRunner();
  const darkHooks = createHookRunner();

  const LightView = loadMobileSummaryView({ isDark: false, reactRuntime: lightHooks.runtime }).MemberDashboardScreenView;
  const DarkView = loadMobileSummaryView({ isDark: true, reactRuntime: darkHooks.runtime }).MemberDashboardScreenView;

  const lightTree = renderTree(
    lightHooks.run(() => LightView({ model: { kind: "view1", props: buildSampleModelProps() } })),
  );
  const darkTree = renderTree(
    darkHooks.run(() => DarkView({ model: { kind: "view1", props: buildSampleModelProps() } })),
  );

  const lightSafeArea = collectNodes(lightTree, (n) => n.type === "SafeAreaView")[0];
  const darkSafeArea = collectNodes(darkTree, (n) => n.type === "SafeAreaView")[0];
  assert.equal(flattenStyle(lightSafeArea.props.style).backgroundColor, "#F2F2F7");
  assert.equal(flattenStyle(darkSafeArea.props.style).backgroundColor, "#000000");

  const lightScroll = collectNodes(lightTree, (n) => n.type === "ScrollView")[0];
  const darkScroll = collectNodes(darkTree, (n) => n.type === "ScrollView")[0];
  const lightRingCard = lightScroll.props.children.find((c) => collectText(c).includes("DAILY ACTIVE GOAL"));
  const darkRingCard = darkScroll.props.children.find((c) => collectText(c).includes("DAILY ACTIVE GOAL"));
  assert.equal(flattenStyle(lightRingCard.props.style).backgroundColor, "#FFFFFF");
  assert.equal(flattenStyle(darkRingCard.props.style).backgroundColor, "#1C1C1E");
});

// ============================================================================
// INTEGRATION TESTS — Controller + Persistence Hook + SecureStore + Mobile View
// ============================================================================

function createIntegrationHarness({
  initialStore = new Map(),
  userId = "member-42",
  os = "ios",
  isDark = false,
  activity = {
    steps: 5282,
    distance_km: 3.46,
    calories_completed: 123,
    calories_target: 180,
    activity_date: "2026-11-23",
  },
  sensorSteps = 5282,
  workoutDurationMinutes = 30,
  workoutCompleted = false,
} = {}) {
  const controllerHooks = createHookRunner();
  const viewHooks = createHookRunner();
  const secureStoreMap = initialStore;
  const storeWrites = [];
  const navCalls = [];
  const state = {
    userId,
    activity,
    sensorSteps,
    workoutDurationMinutes,
    workoutCompleted,
  };

  const rn = createNativeMock({ os, width: 390, height: 844 });
  const dailyGoalMetrics = loadDailyGoalMetrics();
  const mobileTheme = loadMobileTheme(rn);

  const authStoreModule = {
    useAuthStore: (selector) =>
      selector({ user: { id: state.userId, full_name: "Aarav Sharma" } }),
  };

  const secureStoreMock = {
    getItemAsync: async (key) => (secureStoreMap.has(key) ? secureStoreMap.get(key) : null),
    setItemAsync: async (key, value) => {
      secureStoreMap.set(key, value);
      storeWrites.push({ key, value });
    },
  };

  // 1) Real useMemberDailyGoal hook
  const dailyGoalHookModule = compileModule(
    path.join(srcDir, "hooks/useMemberDailyGoal.ts"),
    (id) => {
      if (id === "react") return controllerHooks.runtime;
      if (id === "react-native") return rn;
      if (id === "expo-secure-store") return secureStoreMock;
      if (id.endsWith("useAuthStore")) return authStoreModule;
      if (id.endsWith("dailyGoalMetrics")) return dailyGoalMetrics;
      throw new Error(`Unexpected import in useMemberDailyGoal: ${id}`);
    },
  );

  // 2) Real Mobile View
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark,
    reactRuntime: viewHooks.runtime,
  });

  // 3) Real Shared Controller (MemberDashboardScreen.tsx)
  const controllerModule = compileModule(
    path.join(srcDir, "screens/member/MemberDashboardScreen.tsx"),
    (id) => {
      if (id === "react") return controllerHooks.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-svg") {
        return { __esModule: true, default: createHostComponent("Svg"), Circle: createHostComponent("Circle") };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "@react-navigation/native") {
        return { useNavigation: () => ({ navigate: (r, p) => navCalls.push({ route: r, params: p }) }) };
      }
      if (id.endsWith("MemberDashboardScreen.styles")) {
        return { createStyles: () => ({}), LIGHT_UI: {}, DARK_UI: {} };
      }
      if (id.endsWith("MemberDashboardScreen.presentation")) {
        return {
          MemberDashboardScreenView,
          PanelView: createHostComponent("PanelView"),
          StatTileView: createHostComponent("StatTileView"),
          QuickActionTileView: createHostComponent("QuickActionTileView"),
          StatusPillView: createHostComponent("StatusPillView"),
          ScheduleRowView: createHostComponent("ScheduleRowView"),
          ProgressCircleView: createHostComponent("ProgressCircleView"),
          DashboardStateView: createHostComponent("DashboardStateView"),
        };
      }
      if (id.endsWith("assets/images")) {
        return { images: { strengthCategory: 1, groupTraining: 2, high56: 3 } };
      }
      if (id.endsWith("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.endsWith("hooks/useMember")) {
        const makeQuery = (data) => ({
          data,
          isLoading: false,
          isSuccess: true,
          isRefetching: false,
          error: null,
          refetch: () => {},
        });
        return {
          useMemberDashboard: () =>
            makeQuery({
              member_name: "Aarav Sharma",
              fitness_goal_progress: 60,
              today_attendance_status: "not_checked_in",
              today_workout_plan: {
                workout_plan_name: "Upper Body Strength",
                trainer_name: "Vikram Desai",
                starts_at: "2026-11-23T08:00:00Z",
                completion_status: state.workoutCompleted ? "completed" : "upcoming",
                today_workout: { duration_minutes: state.workoutDurationMinutes },
              },
              today_meal_plan: { meal_plan_name: "Lean Protein Bowl", calories: 580 },
              upcoming_class: { class_name: "HIIT Cardio", time: "06:30 PM", class_type: "Cardio" },
            }),
          useMemberActivity: () => makeQuery({ today: state.activity, items: [] }),
          useMemberAttendance: () => makeQuery({ monthly_attendance_count: 14 }),
          useMemberWorkouts: () => makeQuery([]),
          useMemberProgress: () => makeQuery([]),
          useMemberProfile: () => makeQuery({ full_name: "Aarav Sharma" }),
          useMemberMembership: () => makeQuery(undefined),
          useMemberClasses: () => makeQuery([]),
          useMemberRewards: () => makeQuery([]),
          useMemberGoals: () => makeQuery([]),
          useMemberNotifications: () => makeQuery([]),
          useMemberTrainer: () => makeQuery({ trainer_name: "Vikram Desai" }),
          useMemberMeals: () => makeQuery([]),
          useMemberHealthSettings: () => makeQuery(undefined),
          useUpdateMemberActivityGoals: () => ({ mutate: () => {} }),
          useCreateGoal: () => ({ mutate: () => {} }),
          useUpdateGoal: () => ({ mutate: () => {} }),
        };
      }
      if (id.endsWith("hooks/useMobilePermissions")) {
        return {
          useMobilePermissions: () => ({
            permissionStatuses: { motion: "granted", notifications: "granted", camera: "granted" },
            permissionsOnboardingLoaded: true,
            permissionsOnboardingCompleted: true,
            showPermissionsPrompt: false,
            isRequestingPermissions: false,
            motionPermissionGranted: true,
            notificationsPermissionGranted: true,
            cameraPermissionGranted: true,
            needsMotionSetup: false,
            requestMotionPermission: async () => "granted",
            requestNotificationPermission: async () => "granted",
            requestCameraPermission: async () => "granted",
            requestAllPermissions: async () => {},
            dismissPermissionsPrompt: async () => {},
            openPermissionsPrompt: () => {},
            openDeviceSettings: () => {},
            refreshPermissionStatuses: async () => {},
          }),
        };
      }
      if (id.endsWith("services/api/member")) {
        return { memberApi: { syncActivity: async () => ({}) } };
      }
      if (id.endsWith("hooks/useDailySteps")) {
        return {
          useDailySteps: () => ({
            steps: state.sensorSteps,
            hours: 8,
            date: "2026-11-23",
            status: "tracking",
            enable: () => {},
            addSteps: () => {},
          }),
        };
      }
      if (id.endsWith("hooks/useActivitySync")) {
        return {
          useActivitySync: () => ({
            status: "synced",
            error: null,
            retry: async () => {},
          }),
        };
      }
      if (id.endsWith("hooks/useMemberDailyGoal")) return dailyGoalHookModule;
      if (id.endsWith("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      if (id.endsWith("store/useAuthStore")) return authStoreModule;
      if (id.endsWith("theme/AppThemeProvider")) return { useAppTheme: () => ({ isDark }) };
      if (id.endsWith("utils/formatters")) return { formatDate: (v) => String(v) };
      if (id.endsWith("theme/theme")) return mobileTheme;
      throw new Error(`Unexpected import in MemberDashboardScreen controller: ${id}`);
    },
  );

  function render() {
    const model = controllerHooks.run(() =>
      controllerModule.useMemberDashboardScreenPresentation(),
    );
    const tree = viewHooks.run(() => MemberDashboardScreenView({ model }));
    return { model, tree: renderTree(tree) };
  }

  function unmount() {
    controllerHooks.unmount();
    viewHooks.unmount();
  }

  return { render, unmount, state, secureStoreMap, storeWrites, navCalls };
}

test("Integration 1: Full flow — select Distance ring, customize target to 5 km, persist to SecureStore, and survive app restart", async () => {
  const sharedStorage = new Map();

  // Session 1: Member opens Summary, switches ring to Distance, sets target to 5 km
  const session1 = createIntegrationHarness({ initialStore: sharedStorage, userId: "member-42" });
  let { model, tree } = session1.render();
  await flushMicrotasks();
  ({ model, tree } = session1.render());

  // Initially Steps is active with default targets
  assert.equal(model.props.dailyGoalMetric, "steps");
  assert.equal(model.props.dailyGoalTargets.distanceKm, 6.5);
  assert.ok(collectText(tree).includes("Goal: 10,000"));
  assert.ok(collectText(tree).includes("Goal: 6.5 km"));

  // Tap Distance tab
  const distanceTab = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Daily goal Distance",
  )[0];
  distanceTab.props.onPress();
  await flushMicrotasks();
  ({ model, tree } = session1.render());

  assert.equal(model.props.dailyGoalMetric, "distance");
  assert.ok(collectText(tree).includes("Distance Goal"));

  // Open inline goal editor & choose 5 km
  const editBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Edit daily goal",
  )[0];
  editBtn.props.onPress();
  ({ model, tree } = session1.render());

  const preset5km = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Set Distance goal to 5 km",
  )[0];
  preset5km.props.onPress();
  await flushMicrotasks();
  ({ model, tree } = session1.render());

  assert.equal(model.props.dailyGoalTargets.distanceKm, 5);
  assert.ok(collectText(tree).includes("/ 5 km"));
  assert.ok(collectText(tree).includes("Goal: 5 km"));
  assert.ok(collectText(tree).includes("69% of today's goal")); // 3.46 / 5 = 69%

  // Verify persistence in SecureStore under user-scoped key
  const storedRaw = sharedStorage.get("daily-goal-pref-member-42");
  assert.ok(storedRaw, "Preference must be persisted in SecureStore");
  assert.deepEqual(JSON.parse(storedRaw), {
    metric: "distance",
    targets: { steps: 10000, distanceKm: 5, workoutMinutes: 30, caloriesKcal: 180 },
  });
  session1.unmount();

  // Session 2 (Simulated App Restart): Fresh controller + view hydrating from sharedStorage
  const session2 = createIntegrationHarness({ initialStore: sharedStorage, userId: "member-42" });
  session2.render();
  await flushMicrotasks();
  const restarted = session2.render();

  assert.equal(restarted.model.props.dailyGoalMetric, "distance", "Restarted app must restore Distance ring");
  assert.equal(restarted.model.props.dailyGoalTargets.distanceKm, 5, "Restarted app must restore 5 km target");
  const restartedText = collectText(restarted.tree);
  assert.ok(restartedText.includes("Distance Goal"));
  assert.ok(restartedText.includes("/ 5 km"));
  assert.ok(restartedText.includes("Goal: 5 km"));
  const circles = collectNodes(restarted.tree, (n) => n.type === "Circle");
  assert.equal(circles.length, 2);
  assert.equal(circles[1].props.stroke, "#007AFF");
  session2.unmount();
});

test("Integration 2: Live activity progression closes the active ring and updates fixed bottom Steps & Distance cards together", async () => {
  const sharedStorage = new Map([
    [
      "daily-goal-pref-member-42",
      JSON.stringify({
        metric: "distance",
        targets: { steps: 10000, distanceKm: 5, workoutMinutes: 30 },
      }),
    ],
  ]);

  const harness = createIntegrationHarness({
    initialStore: sharedStorage,
    userId: "member-42",
    sensorSteps: 5282,
    activity: { steps: 5282, distance_km: 3.46, calories_completed: 123, calories_target: 180 },
  });

  harness.render();
  await flushMicrotasks();
  let { tree } = harness.render();
  assert.ok(collectText(tree).includes("69%"));
  assert.ok(!collectText(tree).includes("Tracking distance for today's goal"));

  // Simulate live sensor + backend activity sync crossing both Steps and Distance targets
  harness.state.sensorSteps = 10250;
  harness.state.activity = {
    steps: 10250,
    distance_km: 5.4,
    calories_completed: 340,
    calories_target: 300,
  };

  ({ tree } = harness.render());
  const text = collectText(tree);
  assert.ok(text.includes("108%"), "5.4 km / 5 km should show 108%");
  assert.ok(text.includes("Daily distance goal reached!"));
  assert.ok(!text.includes("Daily distance goal closed!"));
  assert.ok(!text.includes("Celebrate"));
  assert.ok(text.includes("10,250"), "Fixed Steps card should update live to 10,250");
  assert.ok(text.includes("103% of today's goal"), "10,250 / 10,000 = 103% on fixed Steps card");
  assert.ok(text.includes("5.40"), "Fixed Distance card should update live to 5.40 km");
  assert.ok(text.includes("108% of today's goal"), "5.4 / 5 = 108% on fixed Distance card");
  harness.unmount();
});

test("Integration 3: Per-member storage isolation keeps preferences separate across different member logins", async () => {
  const sharedStorage = new Map([
    [
      "daily-goal-pref-member-42",
      JSON.stringify({
        metric: "workout",
        targets: { steps: 12000, distanceKm: 10, workoutMinutes: 45 },
      }),
    ],
  ]);

  const harness = createIntegrationHarness({ initialStore: sharedStorage, userId: "member-42" });
  harness.render();
  await flushMicrotasks();
  let { model, tree } = harness.render();
  assert.equal(model.props.dailyGoalMetric, "workout");
  assert.equal(model.props.dailyGoalTargets.workoutMinutes, 45);
  assert.ok(collectText(tree).includes("Workout Goal"));

  // Switch logged-in account to member-99 (no stored preference yet)
  harness.state.userId = "member-99";
  harness.render();
  await flushMicrotasks();
  ({ model, tree } = harness.render());
  assert.equal(model.props.dailyGoalMetric, "steps", "New user must default cleanly to Steps");
  assert.equal(model.props.dailyGoalTargets.steps, 10000);
  assert.equal(model.props.dailyGoalTargets.distanceKm, 6.5);
  assert.ok(collectText(tree).includes("Steps Goal"));
  assert.ok(collectText(tree).includes("Goal: 10,000"));
  assert.ok(collectText(tree).includes("Goal: 6.5 km"));
  harness.unmount();
});

test("Integration 4: Dual-UI Isolation & Mobile Palette Guard on MemberDashboardScreen mobile view", () => {
  const mobileFile = path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx");
  const source = fs.readFileSync(mobileFile, "utf8");

  // Strict Dual-UI Isolation checks
  assert.ok(!source.includes("expo-secure-store"), "Mobile view must not import expo-secure-store directly");
  assert.ok(!source.includes("@tanstack/react-query"), "Mobile view must not import react-query");
  assert.ok(!source.includes("apiClient"), "Mobile view must not call apiClient directly");
  assert.ok(!source.includes("useMemberDailyGoal"), "Mobile view must receive daily goal state via controller model props");
  assert.ok(!source.includes("useMemo("), "Member mobile views must avoid useMemo for test harness compatibility");

  // Strict 8-color PulseFit palette check
  const allowedHex = new Set([
    "#F2F2F7",
    "#FFFFFF",
    "#000000",
    "#1C1C1E",
    "#E91E63",
    "#007AFF",
    "#34C759",
    "#FF3B30",
  ]);
  const hexMatches = source.match(/#[0-9A-Fa-f]{6}\b/g) || [];
  for (const hex of hexMatches) {
    assert.ok(
      allowedHex.has(hex.toUpperCase()),
      `Disallowed hex color ${hex} found in MemberDashboardScreen.tsx`,
    );
  }
});
