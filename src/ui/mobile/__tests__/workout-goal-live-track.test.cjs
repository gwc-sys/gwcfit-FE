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
  const fontScale = overrides.fontScale ?? 1;
  const appStateListeners = new Set();
  const linkingListeners = new Set();

  const rn = {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    AppState: {
      currentState: "active",
      addEventListener(event, handler) {
        if (event === "change") {
          appStateListeners.add(handler);
        }
        return {
          remove() {
            appStateListeners.delete(handler);
          },
        };
      },
      __emit(nextState) {
        rn.AppState.currentState = nextState;
        for (const handler of [...appStateListeners]) {
          handler(nextState);
        }
      },
      __listenerCount() {
        return appStateListeners.size;
      },
    },
    Linking: {
      addEventListener(event, handler) {
        if (event === "url") linkingListeners.add(handler);
        return {
          remove() {
            linkingListeners.delete(handler);
          },
        };
      },
      __emitUrl(url) {
        for (const handler of [...linkingListeners]) {
          handler({ url });
        }
      },
    },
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
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width, height, fontScale }),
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
  if (tree.props?.children !== undefined) {
    collectNodes(tree.props.children, predicate, out);
  }
  return out;
}

function collectText(tree, out = []) {
  if (tree == null || typeof tree === "boolean") return out;
  if (typeof tree === "string" || typeof tree === "number") {
    out.push(String(tree));
    return out;
  }
  if (Array.isArray(tree)) {
    for (const item of tree) collectText(item, out);
    return out;
  }
  if (typeof tree === "object" && tree.props?.children !== undefined) {
    collectText(tree.props.children, out);
  }
  return out;
}

function loadWorkoutGoalMetrics() {
  return compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), (id) => {
    throw new Error(`Unexpected require in workoutGoalMetrics.ts: ${id}`);
  });
}

function loadWorkoutLiveTrack(goalMetrics = loadWorkoutGoalMetrics()) {
  return compileModule(path.join(srcDir, "utils/workoutLiveTrack.ts"), (id) => {
    if (id === "./workoutGoalMetrics") return goalMetrics;
    throw new Error(`Unexpected require in workoutLiveTrack.ts: ${id}`);
  });
}

function loadWorkoutLiveTrackBridge(options = {}) {
  const rn = options.rn ?? createNativeMock({ os: options.os ?? "ios" });
  const liveTrackUtils = options.liveTrackUtils ?? loadWorkoutLiveTrack();
  const nativeModuleStub = options.nativeModuleStub ?? {
    getCapabilities: async () => ({
      nativeModuleAvailable: false,
      canShowLockScreenLive: false,
    }),
    startLiveActivity: async () => false,
    updateLiveActivity: async () => false,
    stopLiveActivity: async () => false,
    addActionListener: () => ({ remove() {} }),
  };

  return compileModule(path.join(srcDir, "services/workoutLiveTrackBridge.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id === "../../modules/pulsefit-live-activity/src") return nativeModuleStub;
    if (id === "../utils/workoutLiveTrack") return liveTrackUtils;
    if (id === "expo-notifications") {
      if (options.expoNotifications === null) {
        throw new Error("Cannot find module 'expo-notifications'");
      }
      return options.expoNotifications ?? {};
    }
    throw new Error(`Unexpected require in workoutLiveTrackBridge.ts: ${id}`);
  });
}

function loadUseWorkoutLiveTrack({ reactRuntime, rn, sharedController }) {
  const goalMetrics = loadWorkoutGoalMetrics();
  const liveTrackUtils = loadWorkoutLiveTrack(goalMetrics);
  return compileModule(path.join(srcDir, "hooks/useWorkoutLiveTrack.ts"), (id) => {
    if (id === "react") return reactRuntime;
    if (id === "react-native") return rn;
    if (id === "../services/workoutLiveTrackBridge") {
      return {
        getSharedWorkoutLiveTrackController: () => sharedController,
      };
    }
    if (id === "../utils/workoutGoalMetrics") return goalMetrics;
    if (id === "../utils/workoutLiveTrack") return liveTrackUtils;
    throw new Error(`Unexpected require in useWorkoutLiveTrack.ts: ${id}`);
  });
}

function loadMobileWorkoutScreen({ reactRuntime, isDark = false, width = 390, height = 844, os = "ios" }) {
  const rn = createNativeMock({ os, width, height });
  const goalMetrics = loadWorkoutGoalMetrics();
  const liveTrackUtils = loadWorkoutLiveTrack(goalMetrics);
  const assignedPlans = compileModule(path.join(srcDir, "utils/assignedWorkoutPlans.ts"), () => ({}));
  const genderMedia = compileModule(path.join(srcDir, "utils/genderWorkoutMedia.ts"), () => ({}));
  const warmupUtils = compileModule(path.join(srcDir, "utils/workoutWarmup.ts"), (id) => {
    if (id.includes("genderWorkoutMedia")) return genderMedia;
    return {};
  });
  const livePillMod = compileModule(path.join(srcDir, "components/WorkoutLivePill.tsx"), (id) => {
    if (id === "react") return reactRuntime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("workoutLiveTrack")) return liveTrackUtils;
    return {};
  });
  const warmupCardMod = compileModule(path.join(srcDir, "components/WorkoutWarmupCard.tsx"), (id) => {
    if (id === "react") return reactRuntime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("genderWorkoutMedia")) return genderMedia;
    if (id.includes("workoutWarmup")) return warmupUtils;
    if (id.includes("GoogleWarmupSvg")) return { GoogleWarmupSvg: createHostComponent("GoogleWarmupSvg") };
    return {};
  });
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    return {};
  });

  const screenMod = compileModule(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
    (id) => {
      if (id === "react") return reactRuntime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return {
          SafeAreaView: createHostComponent("SafeAreaView"),
          useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
        };
      }
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHostComponent("Svg"),
          Circle: createHostComponent("Circle"),
        };
      }
      if (id === "@expo/vector-icons") {
        return { Ionicons: createHostComponent("Ionicons") };
      }
      if (id === "../../../../theme/AppThemeProvider") {
        return { useAppTheme: () => ({ isDark }) };
      }
      if (id === "../../../../utils/workoutGoalMetrics") {
        return goalMetrics;
      }
      if (id === "../../../../utils/workoutLiveTrack") {
        return liveTrackUtils;
      }
      if (id === "../../../../utils/assignedWorkoutPlans") {
        return assignedPlans;
      }
      if (id === "../../../../utils/workoutWarmup") {
        return warmupUtils;
      }
      if (id === "../../../../components/WorkoutLivePill") {
        return livePillMod;
      }
      if (id === "../../../../components/WorkoutWarmupCard") {
        return warmupCardMod;
      }
      if (id === "../../components/AdaptiveGlassSurface") {
        return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      }
      if (id === "../../components/NativePressable") {
        return { Pressable: createHostComponent("Pressable") };
      }
      if (id === "../../theme/theme") {
        return themeMod;
      }
      if (id === "../../../web/pages/member/MemberWorkoutScreen") {
        return {
          ButtonView: createHostComponent("ButtonView"),
          MetricView: createHostComponent("MetricView"),
          WorkoutCardView: createHostComponent("WorkoutCardView"),
          StateView: createHostComponent("StateView"),
        };
      }
      return {};
    },
  );

  return { MemberWorkoutScreenView: screenMod.MemberWorkoutScreenView, rn };
}

function createDayBasedWorkouts() {
  return [
    {
      workout_plan_uuid: "plan-back-1",
      workout_plan_name: "Back Workout",
      completion_status: "completed",
      completed_workouts: 4,
      weekly_consistency: 44,
      is_assigned_today: true,
      completed_today: true,
      today_duration_minutes: 45,
      today_completed_duration_minutes: 45,
      today_calories_kcal: 248,
      today_completed_calories_kcal: 248,
      monthly_consistency: 44,
      monthly_completed_days: 4,
      monthly_target_days: 9,
      monthly_month_label: "Dec 2026",
      goal: "Back Strength",
      level: "First Level",
      trainer_name: "Trainer Rohit",
      today_workout: {
        duration_minutes: 45,
        exercises: [{ name: "Lat Pulldown", sets: 4, reps: 12 }],
      },
      sessions: [{ name: "Lat Pulldown", sets: 4, reps: 12 }],
      weekly_plan: [],
    },
    {
      workout_plan_uuid: "plan-core-2",
      workout_plan_name: "Evening Core",
      completion_status: "not_started",
      completed_workouts: 1,
      weekly_consistency: 44,
      is_assigned_today: true,
      completed_today: false,
      today_duration_minutes: 45,
      today_completed_duration_minutes: 0,
      today_calories_kcal: 248,
      today_completed_calories_kcal: 0,
      monthly_consistency: 44,
      monthly_completed_days: 4,
      monthly_target_days: 9,
      monthly_month_label: "Dec 2026",
      goal: "Core",
      level: "Intermediate",
      trainer_name: "Trainer Rohit",
      today_workout: {
        duration_minutes: 45,
        exercises: [{ name: "Plank", sets: 3, reps: "60s" }],
      },
      sessions: [{ name: "Plank", sets: 3, reps: "60s" }],
      weekly_plan: [],
    },
    {
      // Not assigned today (e.g. Friday leg day) — MUST NOT inflate today's targets!
      workout_plan_uuid: "plan-legs-fri",
      workout_plan_name: "Friday Leg Day",
      completion_status: "not_started",
      completed_workouts: 2,
      weekly_consistency: 44,
      is_assigned_today: false,
      completed_today: false,
      today_duration_minutes: 0,
      today_completed_duration_minutes: 0,
      today_calories_kcal: 0,
      today_completed_calories_kcal: 0,
      monthly_consistency: 44,
      monthly_completed_days: 4,
      monthly_target_days: 9,
      monthly_month_label: "Dec 2026",
      goal: "Legs",
      level: "Intermediate",
      trainer_name: "Trainer Rohit",
      sessions: [{ day: "Friday", duration_minutes: 60, exercises: [{ name: "Back Squat" }] }],
      weekly_plan: [],
    },
  ];
}

function createSampleWorkoutModel(overrides = {}) {
  const goalMetrics = loadWorkoutGoalMetrics();
  const workouts = overrides.workouts ?? createDayBasedWorkouts();
  const dayGoalData = overrides.dayGoalData ?? goalMetrics.computeDayWorkoutGoalData(workouts);

  return {
    kind: "view1",
    props: {
      query: { isLoading: false, isRefetching: false, refetch: () => {} },
      classesQuery: { isLoading: false, isRefetching: false, refetch: () => {} },
      dayGoalData,
      completed: dayGoalData.completed,
      consistency: dayGoalData.consistency,
      calories: dayGoalData.calories,
      duration: dayGoalData.duration,
      workoutGoalTargets: dayGoalData.targets,
      workouts,
      classes: [],
      profile: { full_name: "Mahesh Member", weight: 70 },
      unreadNotifications: [],
      navigation: { navigate: () => {} },
      ...overrides,
    },
  };
}

// ---------------------------------------------------------------------------
// 1. workoutGoalMetrics.ts: Day-Based Workout & Month-Wise Consistency Tests
// ---------------------------------------------------------------------------
test("1. computeDayWorkoutGoalData derives today's real duration, energy, assigned workouts & month-wise consistency", () => {
  const m = loadWorkoutGoalMetrics();
  const workouts = createDayBasedWorkouts();

  const dayData = m.computeDayWorkoutGoalData(workouts, { weightKg: 70 });

  // Only the 2 plans assigned TODAY count (Friday Leg Day excluded!)
  assert.equal(dayData.todayAssignedCount, 2);
  assert.equal(dayData.completed, 1);
  assert.equal(dayData.completedTarget, 2);
  assert.equal(dayData.duration, 45);
  assert.equal(dayData.durationTarget, 90);
  assert.equal(dayData.calories, 248);
  assert.equal(dayData.caloriesTarget, 496);
  assert.equal(dayData.consistency, 44);
  assert.equal(dayData.consistencyTarget, 100);
  assert.equal(dayData.monthlyCompletedDays, 4);
  assert.equal(dayData.monthlyTargetDays, 9);
  assert.equal(dayData.monthLabel, "Dec 2026");
  assert.equal(dayData.monthShort, "Dec");
  assert.equal(dayData.hasWorkoutToday, true);

  // Verify all 4 selectable rings from this real day data
  const input = {
    completed: dayData.completed,
    consistency: dayData.consistency,
    calories: dayData.calories,
    duration: dayData.duration,
    monthlyCompletedDays: dayData.monthlyCompletedDays,
    monthlyTargetDays: dayData.monthlyTargetDays,
    monthLabel: dayData.monthLabel,
  };

  const dur = m.computeWorkoutGoalSummary(input, "duration", dayData.targets);
  assert.equal(dur.activeRing.metric, "duration");
  assert.equal(dur.activeRing.accentColor, "#007AFF");
  assert.equal(dur.durationDisplay, "45m");
  assert.equal(dur.durationGoalDisplay, "1h 30m");
  assert.equal(dur.activeRing.percent, 50);
  assert.equal(dur.activeRing.remainingText, "45m left today");

  const comp = m.computeWorkoutGoalSummary(input, "completed", dayData.targets);
  assert.equal(comp.activeRing.metric, "completed");
  assert.equal(comp.activeRing.accentColor, "#E91E63");
  assert.equal(comp.activeRing.percent, 50);
  assert.equal(comp.activeRing.centerValueText, "1 / 2");
  assert.equal(comp.activeRing.remainingText, "1 workout left today");

  const cons = m.computeWorkoutGoalSummary(input, "consistency", dayData.targets);
  assert.equal(cons.activeRing.metric, "consistency");
  assert.equal(cons.activeRing.label, "Monthly Consistency");
  assert.equal(cons.activeRing.shortLabel, "DEC MONTH");
  assert.equal(cons.activeRing.accentColor, "#34C759");
  assert.equal(cons.activeRing.percent, 44);
  assert.equal(cons.activeRing.centerValueText, "4/9 days");
  assert.equal(cons.activeRing.remainingText, "4 of 9 days completed in Dec");

  const cal = m.computeWorkoutGoalSummary(input, "calories", dayData.targets);
  assert.equal(cal.activeRing.metric, "calories");
  assert.equal(cal.activeRing.accentColor, "#FF3B30");
  assert.equal(cal.activeRing.percent, 50);
  assert.equal(cal.caloriesDisplay, "248");
  assert.equal(cal.caloriesGoalDisplay, "496");
  assert.equal(cal.activeRing.remainingText, "248 kcal left today");
});

test("2. workoutGoalMetrics: rest-day 0 targets have zero fake fallbacks, client fallback computes real duration/energy, over-100% caps at 100%", () => {
  const m = loadWorkoutGoalMetrics();

  // Rest day (no workouts assigned today) -> 0 targets, 0%, no divide-by-zero, no fake defaults
  const restData = m.computeDayWorkoutGoalData([], { today: new Date(2026, 11, 9) });
  assert.equal(restData.hasWorkoutToday, false);
  assert.equal(restData.durationTarget, 0);
  assert.equal(restData.completedTarget, 0);
  assert.equal(restData.caloriesTarget, 0);

  const restDur = m.computeWorkoutGoalSummary(restData, "duration", restData.targets);
  assert.equal(restDur.activeRing.percent, 0);
  assert.equal(restDur.activeRing.ringFillPercent, 0);
  assert.equal(restDur.activeRing.remainingText, "No workout scheduled today");

  const restComp = m.computeWorkoutGoalSummary(restData, "completed", restData.targets);
  assert.equal(restComp.activeRing.percent, 0);
  assert.equal(restComp.activeRing.remainingText, "No workout assigned today");

  // Client fallback (payload without backend today_duration_minutes/today_calories_kcal)
  const fallbackData = m.computeDayWorkoutGoalData(
    [
      {
        workout_plan_uuid: "plan-flat-1",
        workout_plan_name: "Back Workout",
        goal: "Back",
        level: "First Level",
        completion_status: "not_started",
        completed_workouts: 0,
        missed_workouts: 0,
        weekly_consistency: 0,
        sessions: [
          { name: "Lat Pulldown" },
          { name: "Barbell Row" },
          { name: "Cable Row" },
          { name: "DB Row" },
          { name: "Face Pull" },
          { name: "Back Extension" },
        ],
        weekly_plan: [],
      },
    ],
    { weightKg: 70, today: new Date(2026, 11, 9) },
  );
  assert.equal(fallbackData.durationTarget, 48, "6 exercises => 48 min duration");
  assert.equal(fallbackData.caloriesTarget, 265, "48 min moderate gym workout @ 70kg => 265 kcal");
  assert.equal(fallbackData.completedTarget, 1);
  assert.equal(fallbackData.completed, 0);
  assert.equal(fallbackData.monthlyTargetDays, 31, "Full calendar month target days (Dec 2026 = 31)");
  assert.equal(fallbackData.monthLabel, "Dec 2026");

  // Over-100% completion caps ring fill at 100%
  const over = m.computeWorkoutGoalSummary(
    { completed: 2, consistency: 100, calories: 600, duration: 110 },
    "calories",
    { durationMinutes: 90, completedWorkouts: 1, consistencyPercent: 100, caloriesKcal: 400 },
  );
  assert.equal(over.activeRing.percent, 150);
  assert.equal(over.activeRing.ringFillPercent, 100);
  assert.equal(over.activeRing.isComplete, true);

  assert.equal(m.sanitizeWorkoutGoalMetric("unknown"), "duration");
  assert.equal(m.getWorkoutGoalStorageKey("usr/123@gym"), "workout-goal-pref-usr_123_gym");
  assert.equal(m.getWorkoutGoalStorageKey(null), "workout-goal-pref-member");
  const corrupted = m.parseWorkoutGoalPreference("{not-valid-json");
  assert.deepEqual(corrupted, m.DEFAULT_WORKOUT_GOAL_PREFERENCE);
});

// ---------------------------------------------------------------------------
// 2. workoutLiveTrack.ts unit tests
// ---------------------------------------------------------------------------
test("3. workoutLiveTrack: 3-mode pill cycle (Warm-Up -> Workout -> Workout Goal), 4-step goal cycle, clock & drift-free lock-screen timer", () => {
  const lt = loadWorkoutLiveTrack();

  // New 3-mode Dynamic Pill cycle: Warm-Up -> Workout -> Workout Goal -> Warm-Up
  assert.equal(lt.getNextLiveTrackMode("warmup"), "workout");
  assert.equal(lt.getNextLiveTrackMode("workout"), "goal");
  assert.equal(lt.getNextLiveTrackMode("goal"), "warmup");
  assert.equal(lt.getNextLiveTrackMode("bogus"), "warmup");
  assert.equal(lt.getLiveTrackModeLabel("warmup"), "Warm-Up");
  assert.equal(lt.getLiveTrackModeLabel("workout"), "Workout");
  assert.equal(lt.getLiveTrackModeLabel("goal"), "Workout Goal");

  assert.equal(lt.getNextLiveTrackMetric("duration"), "completed");
  assert.equal(lt.getNextLiveTrackMetric("completed"), "consistency");
  assert.equal(lt.getNextLiveTrackMetric("consistency"), "calories");
  assert.equal(lt.getNextLiveTrackMetric("calories"), "duration");
  assert.equal(lt.getNextLiveTrackMetric("bogus"), "duration");

  assert.equal(lt.formatLiveElapsedClock(0), "00:00");
  assert.equal(lt.formatLiveElapsedClock(309), "05:09");
  assert.equal(lt.formatLiveElapsedClock(3723), "1:02:03");
  assert.equal(lt.formatLiveElapsedClock(-42), "00:00");
  assert.equal(lt.formatLiveElapsedClock(Number.NaN), "00:00");

  const startedAt = 1_700_000_000_000;
  assert.equal(lt.computeElapsedSecondsFromStart(startedAt, startedAt + 900_000), 900);
  assert.equal(lt.computeElapsedSecondsFromStart(startedAt, startedAt - 5_000), 0);
  assert.equal(lt.computeElapsedSecondsFromStart(null, startedAt), 0);
});

test("4. workoutLiveTrack: buildLiveTrackSnapshot builds Warm-Up, Workout, and Workout Goal pill + lock-screen payloads with live timing", () => {
  const lt = loadWorkoutLiveTrack();
  const startedAt = 1_700_000_000_000;
  const now = startedAt + 125_000; // 02:05
  const input = {
    completed: 1,
    consistency: 44,
    calories: 248,
    duration: 45,
    monthlyCompletedDays: 4,
    monthlyTargetDays: 9,
    monthLabel: "Dec 2026",
  };
  const targets = {
    durationMinutes: 90,
    completedWorkouts: 2,
    consistencyPercent: 100,
    caloriesKcal: 496,
  };

  // Mode 1: Warm-Up active
  const warmupSnap = lt.buildLiveTrackSnapshot({
    input,
    targets,
    activeMetric: "duration",
    activeMode: "warmup",
    warmup: {
      active: true,
      mode: "active",
      paused: false,
      title: "Upper Body Warm-Up",
      drillName: "Band Pull-Aparts",
      completedDrillsCount: 1,
      totalDrillsCount: 4,
      secondsLeft: 75,
      totalSeconds: 90,
      durationMinutes: 7,
      startedAtEpochMs: startedAt,
      completed: false,
      workoutName: "Back Workout",
    },
    workoutName: "Back Workout",
    startedAtEpochMs: startedAt,
    nowEpochMs: now,
  });
  assert.equal(warmupSnap.activeMode, "warmup");
  assert.equal(warmupSnap.modeLabel, "Warm-Up");
  assert.equal(warmupSnap.nextModeLabel, "Workout");
  assert.equal(warmupSnap.pillAccentColor, "#FF3B30");
  assert.equal(warmupSnap.liveTimerLabel, "01:15");
  assert.ok(warmupSnap.pillText.includes("Warm-Up") && warmupSnap.pillText.includes("01:15"));
  assert.ok(warmupSnap.body.includes("Warm-Up:") && warmupSnap.body.includes("Workout:"));

  // Mode 2: Workout active
  const workoutSnap = lt.buildLiveTrackSnapshot({
    input,
    targets,
    activeMetric: "duration",
    activeMode: "workout",
    workoutSession: {
      active: true,
      paused: false,
      workoutPlanUuid: "plan-back-1",
      workoutName: "Back Workout",
      exerciseName: "Lat Pulldown",
      exerciseIndex: 0,
      totalExercises: 5,
      doneSets: 2,
      totalSets: 16,
      restSeconds: 0,
      startedAtEpochMs: startedAt,
      elapsedSeconds: 125,
    },
    workoutName: "Back Workout",
    startedAtEpochMs: startedAt,
    nowEpochMs: now,
  });
  assert.equal(workoutSnap.activeMode, "workout");
  assert.equal(workoutSnap.modeLabel, "Workout");
  assert.equal(workoutSnap.nextModeLabel, "Workout Goal");
  assert.equal(workoutSnap.pillAccentColor, "#E91E63");
  assert.equal(workoutSnap.liveTimerLabel, "02:05");
  assert.ok(workoutSnap.pillText.includes("Workout") && workoutSnap.pillText.includes("02:05"));

  // Mode 3: Workout Goal
  const goalSnap = lt.buildLiveTrackSnapshot({
    input,
    targets,
    activeMetric: "duration",
    activeMode: "goal",
    workoutName: "Back Workout",
    startedAtEpochMs: startedAt,
    nowEpochMs: now,
  });
  assert.equal(goalSnap.activeMode, "goal");
  assert.equal(goalSnap.modeLabel, "Workout Goal");
  assert.equal(goalSnap.nextModeLabel, "Warm-Up");
  assert.equal(goalSnap.pillAccentColor, "#007AFF");
  assert.equal(goalSnap.liveTimerLabel, "02:05");
  assert.ok(goalSnap.pillText.includes("Goal") && goalSnap.pillText.includes("45m/1h 30m") && goalSnap.pillText.includes("02:05"));
  assert.ok(goalSnap.body.includes("Duration: 45m/1h 30m (50%)"));
  assert.ok(goalSnap.body.includes("Consistency: 44% (4/9d Dec)"));
  assert.ok(goalSnap.body.includes("Energy: 248/496 kcal"));

  assert.equal(lt.formatLockScreenStatusLabel("native_live_activity", "ios"), "Dynamic Island & Lock Screen Live");
  assert.equal(lt.formatLockScreenStatusLabel("native_live_activity", "android"), "Lock Screen Live Active");
  assert.equal(lt.formatLockScreenStatusLabel("local_notification", "android"), "Lock Screen Live Notification Active");
  assert.equal(lt.formatLockScreenStatusLabel("in_app_only", "ios"), "In-App Island Only");
});

// ---------------------------------------------------------------------------
// 3. workoutLiveTrackBridge.ts controller unit tests
// ---------------------------------------------------------------------------
test("5. workoutLiveTrackBridge: uses native Live Activity when supported and forwards/cleans up actions", async () => {
  const lt = loadWorkoutLiveTrack();
  const { createWorkoutLiveTrackController } = loadWorkoutLiveTrackBridge();
  const calls = [];
  let nativeActionCb = null;
  let notifActionCb = null;
  let removedNative = 0;
  let removedNotif = 0;

  const controller = createWorkoutLiveTrackController({
    platform: "android",
    nativeAdapter: {
      isSupported: async () => true,
      start: async (snap) => {
        calls.push(["native.start", snap.activeMetric]);
        return true;
      },
      update: async (snap) => {
        calls.push(["native.update", snap.activeMetric]);
        return true;
      },
      stop: async () => {
        calls.push(["native.stop"]);
        return true;
      },
      addActionListener: (cb) => {
        nativeActionCb = cb;
        return { remove: () => { removedNative += 1; nativeActionCb = null; } };
      },
    },
    notificationsAdapter: {
      ensureSetup: async () => {
        calls.push(["notif.ensureSetup"]);
        return { granted: true };
      },
      presentOrUpdate: async () => {
        calls.push(["notif.presentOrUpdate"]);
        return true;
      },
      dismiss: async () => {
        calls.push(["notif.dismiss"]);
      },
      addActionListener: (cb) => {
        notifActionCb = cb;
        return { remove: () => { removedNotif += 1; notifActionCb = null; } };
      },
    },
  });

  const received = [];
  const sub = controller.subscribeActions((action) => received.push(action));

  const snap1 = lt.buildLiveTrackSnapshot({
    input: { completed: 1, consistency: 44, calories: 248, duration: 45 },
    activeMetric: "duration",
    startedAtEpochMs: 1000,
    nowEpochMs: 1000,
  });
  const startRes = await controller.start(snap1);
  assert.deepEqual(startRes, { active: true, transport: "native_live_activity", reason: null });
  assert.equal(controller.getActiveTransport(), "native_live_activity");

  const snap2 = lt.buildLiveTrackSnapshot({
    input: { completed: 1, consistency: 44, calories: 248, duration: 45 },
    activeMetric: "completed",
    startedAtEpochMs: 1000,
    nowEpochMs: 5000,
  });
  const updRes = await controller.update(snap2);
  assert.deepEqual(updRes, { active: true, transport: "native_live_activity", reason: null });

  nativeActionCb("next_metric");
  notifActionCb("open");
  nativeActionCb("stop");
  assert.deepEqual(received, ["next_metric", "open", "stop"]);

  await controller.stop();
  assert.equal(controller.getActiveTransport(), "in_app_only");
  assert.deepEqual(calls, [
    ["native.start", "duration"],
    ["native.update", "completed"],
    ["native.stop"],
  ]);

  sub.remove();
  assert.equal(removedNative, 1);
  assert.equal(removedNotif, 1);
});

test("6. workoutLiveTrackBridge: falls back to local notification when native unsupported/throws, handles denial & web", async () => {
  const lt = loadWorkoutLiveTrack();
  const { createWorkoutLiveTrackController } = loadWorkoutLiveTrackBridge();
  const snap = lt.buildLiveTrackSnapshot({
    input: { completed: 1, consistency: 50, calories: 248, duration: 45 },
    activeMetric: "duration",
    startedAtEpochMs: 1000,
    nowEpochMs: 1000,
  });

  const presented = [];
  let dismissed = 0;
  const fallbackCtrl = createWorkoutLiveTrackController({
    platform: "ios",
    nativeAdapter: {
      isSupported: async () => true,
      start: async () => { throw new Error("Widget Extension target not attached"); },
      update: async () => false,
      stop: async () => false,
      addActionListener: () => ({ remove() {} }),
    },
    notificationsAdapter: {
      ensureSetup: async () => ({ granted: true }),
      presentOrUpdate: async (s) => { presented.push(s.activeMetric); return true; },
      dismiss: async () => { dismissed += 1; },
      addActionListener: () => ({ remove() {} }),
    },
  });
  const resFallback = await fallbackCtrl.start(snap);
  assert.deepEqual(resFallback, { active: true, transport: "local_notification", reason: null });
  assert.deepEqual(presented, ["duration"]);
  await fallbackCtrl.stop();
  assert.equal(dismissed, 1);

  const deniedCtrl = createWorkoutLiveTrackController({
    platform: "ios",
    nativeAdapter: {
      isSupported: async () => false,
      start: async () => false,
      update: async () => false,
      stop: async () => false,
      addActionListener: () => ({ remove() {} }),
    },
    notificationsAdapter: {
      ensureSetup: async () => ({ granted: false, reason: "PERMISSION_DENIED" }),
      presentOrUpdate: async () => true,
      dismiss: async () => {},
      addActionListener: () => ({ remove() {} }),
    },
  });
  const resDenied = await deniedCtrl.start(snap);
  assert.deepEqual(resDenied, { active: false, transport: "in_app_only", reason: "PERMISSION_DENIED" });

  let webAdapterTouched = false;
  const webCtrl = createWorkoutLiveTrackController({
    platform: "web",
    nativeAdapter: {
      isSupported: async () => { webAdapterTouched = true; return true; },
      start: async () => true,
      update: async () => true,
      stop: async () => true,
      addActionListener: () => ({ remove() {} }),
    },
    notificationsAdapter: {
      ensureSetup: async () => { webAdapterTouched = true; return { granted: true }; },
      presentOrUpdate: async () => true,
      dismiss: async () => {},
      addActionListener: () => ({ remove() {} }),
    },
  });
  const resWeb = await webCtrl.start(snap);
  assert.deepEqual(resWeb, { active: false, transport: "in_app_only", reason: "WEB_UNSUPPORTED" });
  assert.equal(webAdapterTouched, false);
});

// ---------------------------------------------------------------------------
// 4. useWorkoutLiveTrack hook unit test
// ---------------------------------------------------------------------------
test("7. useWorkoutLiveTrack: auto-starts on Warm-Up or Workout, pushes live time on phone lock, and cycles Warm-Up -> Workout -> Workout Goal from lock screen", async () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "ios" });
  const events = [];
  let actionListener = null;

  const fakeController = {
    start: async (snap) => {
      events.push(["start", snap.activeMode]);
      return { active: true, transport: "native_live_activity", reason: null };
    },
    update: async (snap) => {
      events.push(["update", snap.activeMode]);
      return { active: true, transport: "native_live_activity", reason: null };
    },
    stop: async () => {
      events.push(["stop"]);
    },
    getActiveTransport: () => "native_live_activity",
    subscribeActions: (cb) => {
      actionListener = cb;
      return { remove: () => { actionListener = null; } };
    },
  };

  const { useWorkoutLiveTrack } = loadUseWorkoutLiveTrack({
    reactRuntime: runner.runtime,
    rn,
    sharedController: fakeController,
  });

  let activeMetric = "duration";
  let warmupLive = null;
  let workoutSessionLive = null;
  let openCalls = 0;
  const targets = { durationMinutes: 90, completedWorkouts: 2, consistencyPercent: 100, caloriesKcal: 496 };

  const renderHook = () =>
    runner.run(() =>
      useWorkoutLiveTrack({
        activeMetric,
        onSelectMetric: (next) => { activeMetric = next; },
        targets,
        completed: 1,
        consistency: 44,
        calories: 248,
        duration: 45,
        monthlyCompletedDays: 4,
        monthlyTargetDays: 9,
        monthLabel: "Dec 2026",
        workoutName: "Back Workout",
        warmupLive,
        workoutSessionLive,
        onOpenWorkoutScreen: () => { openCalls += 1; },
      }),
    );

  // 1. Idle when neither Warm-Up nor Workout is active
  let state = renderHook();
  assert.equal(state.isLiveTracking, false);
  assert.equal(state.snapshot, null);

  // 2. Starting Warm-Up automatically opens Dynamic Pill & Lock Screen on "warmup" mode!
  warmupLive = {
    active: true,
    mode: "active",
    paused: false,
    title: "Upper Body Warm-Up",
    drillName: "Arm Swings",
    completedDrillsCount: 0,
    totalDrillsCount: 4,
    secondsLeft: 120,
    totalSeconds: 120,
    durationMinutes: 7,
    startedAtEpochMs: Date.now(),
    completed: false,
    workoutName: "Back Workout",
  };
  state = renderHook();
  await flushMicrotasks();
  state = renderHook();
  assert.equal(state.isLiveTracking, true);
  assert.equal(state.activeMode, "warmup");
  assert.equal(state.transport, "native_live_activity");
  assert.equal(state.lockScreenStatusText, "Dynamic Island & Lock Screen Live");
  assert.deepEqual(events, [["start", "warmup"]]);

  // 3. Phone locks -> immediately pushes live Warm-Up/Workout snapshot to Lock Screen!
  rn.AppState.__emit("background");
  await flushMicrotasks();
  assert.deepEqual(events, [
    ["start", "warmup"],
    ["update", "warmup"],
  ]);

  // 4. User taps Lock Screen switch action -> cycles Warm-Up -> Workout -> Workout Goal -> Warm-Up!
  actionListener("next_metric");
  state = renderHook();
  assert.equal(state.activeMode, "workout");
  await flushMicrotasks();

  actionListener("next_metric");
  state = renderHook();
  assert.equal(state.activeMode, "goal");
  await flushMicrotasks();

  // iOS Lock Screen widget URL tap (`pulsefit://live-track/next`) also cycles back to Warm-Up!
  rn.Linking.__emitUrl("pulsefit://live-track/next");
  state = renderHook();
  assert.equal(state.activeMode, "warmup");
  await flushMicrotasks();

  assert.deepEqual(events, [
    ["start", "warmup"],
    ["update", "warmup"],
    ["update", "workout"],
    ["update", "goal"],
    ["update", "warmup"],
  ]);

  actionListener("open");
  assert.equal(openCalls, 1);

  // 5. Stopping Warm-Up automatically stops Live Track & dismisses Lock Screen!
  warmupLive = { ...warmupLive, active: false, mode: "idle" };
  state = renderHook();
  await flushMicrotasks();
  state = renderHook();
  assert.equal(state.isLiveTracking, false);
  assert.equal(events[events.length - 1][0], "stop");

  // 6. Starting Main Workout automatically activates Live Track on "workout" mode!
  workoutSessionLive = {
    active: true,
    paused: false,
    workoutPlanUuid: "plan-back-1",
    workoutName: "Back Workout",
    exerciseName: "Lat Pulldown",
    exerciseIndex: 0,
    totalExercises: 5,
    doneSets: 1,
    totalSets: 15,
    restSeconds: 0,
    startedAtEpochMs: Date.now(),
    elapsedSeconds: 30,
  };
  state = renderHook();
  await flushMicrotasks();
  state = renderHook();
  assert.equal(state.isLiveTracking, true);
  assert.equal(state.activeMode, "workout");
  assert.deepEqual(events[events.length - 1], ["start", "workout"]);

  runner.unmount();
});

// ---------------------------------------------------------------------------
// 5. MemberWorkoutScreenView mobile UI, No Manual Live Track Button & Auto Dynamic Pill
// ---------------------------------------------------------------------------
test("8. MemberWorkoutScreenView: removes manual Live Track & Set Goal buttons, hides pill while idle, keeps Workout Goal intact", () => {
  const runner = createHookRunner();
  const { MemberWorkoutScreenView } = loadMobileWorkoutScreen({
    reactRuntime: runner.runtime,
    isDark: false,
  });

  const tree = renderTree(runner.run(() => MemberWorkoutScreenView({ model: createSampleWorkoutModel() })));
  const texts = collectText(tree);

  assert.ok(texts.includes("TRAINING & PROGRAMS"), "Hero kicker should be visible");
  assert.ok(!texts.includes("Workouts"), "Removed 'Workouts' heading must not render under TRAINING & PROGRAMS");
  assert.ok(texts.includes("WORKOUT GOAL"), "Single-ring card header should render");
  assert.ok(texts.includes("Today's Workout"), "Header pill should reflect Today's Workout");

  // Confirm manual Live Track button & Set Goal button are COMPLETELY REMOVED
  assert.ok(!texts.includes("Live Track"), "Manual Live Track button text must be removed");
  assert.equal(
    collectNodes(tree, (n) => n.props?.accessibilityLabel === "Live Track").length,
    0,
    "Manual Live Track button must be completely removed",
  );
  assert.equal(
    collectNodes(tree, (n) => n.props?.testID === "workout-live-dynamic-pill").length,
    0,
    "Dynamic Pill must stay hidden until Warm-Up or Workout starts",
  );
  assert.ok(!texts.includes("Set Goal"), "Set Goal button text must be removed");
  assert.equal(
    collectNodes(tree, (n) => n.props?.accessibilityLabel === "Edit workout goal").length,
    0,
    "Edit workout goal button must be completely removed",
  );

  // Default Total Duration from today's 2 assigned workouts (45m done / 1h 30m planned = 50%)
  assert.ok(texts.includes("45m"), "Default Total Duration current value should render 45m");
  assert.ok(texts.includes("50%"), "Default Total Duration percentage should render 50%");
  assert.ok(texts.includes("45m left today"), "Remaining duration text should reflect today");

  // Compact quick pills inside ring card keep the 3 non-active metrics glanceable
  assert.ok(texts.includes("1/2 done"), "Completed quick pill should show 1/2 done for today's workouts");
  assert.ok(texts.includes("44%"), "Monthly consistency quick pill should show 44%");
  assert.ok(texts.includes("248 kcal"), "Today's energy quick pill should show 248 kcal");

  const svgs = collectNodes(tree, (n) => n.type === "Svg");
  const circles = collectNodes(tree, (n) => n.type === "Circle");
  assert.equal(svgs.length, 1, "Should render exactly 1 single SVG ring");
  assert.equal(circles.length, 2, "Single ring should contain 2 Circle elements (track + progress)");
  assert.equal(circles[1].props.stroke, "#007AFF", "Default active ring stroke must be #007AFF (Total Duration)");

  runner.unmount();
});

test("9. MemberWorkoutScreenView: starting Warm-Up auto-shows Dynamic Pill, tapping pill cycles Warm-Up -> Workout -> Workout Goal, and Consistency/Rest Day stay intact", () => {
  const runner = createHookRunner();
  const { MemberWorkoutScreenView } = loadMobileWorkoutScreen({
    reactRuntime: runner.runtime,
    isDark: false,
  });
  const baseWorkouts = createDayBasedWorkouts();
  // Use Evening Core (not completed yet) as the primary expanded workout so Start Warm-Up is visible
  const model = createSampleWorkoutModel({
    workouts: [baseWorkouts[1], baseWorkouts[0], baseWorkouts[2]],
  });
  const renderView = () => renderTree(runner.run(() => MemberWorkoutScreenView({ model })));

  // Switch to Monthly Consistency tab -> header pill shows Dec 2026 & center shows 4/9 days
  let tree = renderView();
  const consistencyTab = collectNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Workout goal Monthly Consistency",
  )[0];
  assert.ok(consistencyTab, "Monthly Consistency tab should exist");
  consistencyTab.props.onPress();

  tree = renderView();
  let texts = collectText(tree);
  assert.equal(collectNodes(tree, (n) => n.type === "Circle")[1].props.stroke, "#34C759");
  assert.ok(texts.includes("Dec 2026"), "Header badge should show current month Dec 2026");
  assert.ok(texts.includes("4/9 days"), "Consistency ring should show 4/9 days");
  assert.ok(texts.includes("4 of 9 days completed in Dec"), "Remaining text should describe month-wise progress");

  // Confirm Dynamic Pill is NOT shown before starting Warm-Up or Workout
  assert.equal(
    collectNodes(tree, (n) => n.props?.testID === "workout-live-dynamic-pill").length,
    0,
  );

  // Tap "Start Warm-Up" -> Dynamic Pill MUST appear automatically on Warm-Up!
  const startWarmupBtn = collectNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Start Warm-Up",
  )[0];
  assert.ok(startWarmupBtn, "Start Warm-Up button should be rendered on active workout card");
  startWarmupBtn.props.onPress();

  // Re-render to flush WorkoutWarmupCard -> MemberWorkoutScreen onLiveStateChange
  tree = renderView();
  tree = renderView();

  const expectedCycle = [
    { modeLabel: "Warm-Up", textPrefix: "Warm-Up" },
    { modeLabel: "Workout", textPrefix: "Workout" },
    { modeLabel: "Workout Goal", textPrefix: "Goal" },
    { modeLabel: "Warm-Up", textPrefix: "Warm-Up" },
  ];

  for (let i = 0; i < expectedCycle.length; i += 1) {
    tree = renderView();
    const step = expectedCycle[i];
    const pillBtn = collectNodes(
      tree,
      (n) => n.props?.accessibilityLabel === `Live track ${step.modeLabel}. Tap to switch option`,
    )[0];
    assert.ok(pillBtn, `Step ${i}: Dynamic Pill should display mode '${step.modeLabel}'`);
    const pillTexts = collectText(pillBtn).join(" ");
    assert.ok(
      pillTexts.includes(step.textPrefix) && /\d{2}:\d{2}/.test(pillTexts),
      `Step ${i}: pill text '${pillTexts}' should include '${step.textPrefix}' and live MM:SS timer`,
    );
    if (i < expectedCycle.length - 1) {
      pillBtn.props.onPress();
    }
  }

  // Close Dynamic Pill via Stop Live Track button
  const closeBtn = collectNodes(tree, (n) => n.props?.accessibilityLabel === "Stop Live Track")[0];
  assert.ok(closeBtn, "Stop Live Track close button should exist");
  closeBtn.props.onPress();
  tree = renderView();
  tree = renderView();
  assert.equal(
    collectNodes(tree, (n) => n.props?.testID === "workout-live-dynamic-pill").length,
    0,
  );
  runner.unmount();

  // Verify Rest Day (no workouts assigned today) renders honestly with 0% and Rest Day pill
  const restRunner = createHookRunner();
  const { MemberWorkoutScreenView: RestView } = loadMobileWorkoutScreen({
    reactRuntime: restRunner.runtime,
    isDark: false,
  });
  const restModel = createSampleWorkoutModel({ workouts: [] });
  const restTree = renderTree(restRunner.run(() => RestView({ model: restModel })));
  const restTexts = collectText(restTree);
  assert.ok(restTexts.includes("Rest Day"), "Rest Day badge should render when no workouts are scheduled today");
  assert.ok(restTexts.includes("No workout scheduled today"), "Rest day copy should render honestly");
  assert.ok(restTexts.includes("0%"), "Rest day ring should be 0%");
  restRunner.unmount();
});

test("10. MemberWorkoutScreenView: controller mode renders Dynamic Pill across lock-screen transports, delegates pill tap & stop, and has no manual Live Track button", () => {
  const lt = loadWorkoutLiveTrack();
  const cases = [
    {
      transport: "native_live_activity",
      lockScreenStatusText: "Dynamic Island & Lock Screen Live",
      lockScreenReason: null,
      expectedCaption: "Dynamic Island & Lock Screen Live",
      expectedIcon: "lock-closed-outline",
    },
    {
      transport: "local_notification",
      lockScreenStatusText: "Lock Screen Live Notification Active",
      lockScreenReason: null,
      expectedCaption: "Lock Screen Live Notification Active",
      expectedIcon: "lock-closed-outline",
    },
    {
      transport: "in_app_only",
      lockScreenStatusText: "In-App Island Only",
      lockScreenReason: "PERMISSION_DENIED",
      expectedCaption: "Allow notifications to show on lock screen",
      expectedIcon: "phone-portrait-outline",
    },
    {
      transport: "in_app_only",
      lockScreenStatusText: "In-App Island Only",
      lockScreenReason: "NOTIFICATIONS_UNAVAILABLE",
      expectedCaption: "In-App Island Only • Use dev build for lock screen",
      expectedIcon: "phone-portrait-outline",
    },
  ];

  for (const tc of cases) {
    const runner = createHookRunner();
    const { MemberWorkoutScreenView } = loadMobileWorkoutScreen({
      reactRuntime: runner.runtime,
      isDark: true,
    });
    const delegated = [];
    const startedAt = 1_700_000_000_000;
    const snap = lt.buildLiveTrackSnapshot({
      input: { completed: 1, consistency: 44, calories: 248, duration: 45 },
      targets: { durationMinutes: 90, completedWorkouts: 2, consistencyPercent: 100, caloriesKcal: 496 },
      activeMetric: "duration",
      activeMode: "workout",
      workoutSession: {
        active: true,
        paused: false,
        workoutPlanUuid: "plan-back-1",
        workoutName: "Back Workout",
        exerciseName: "Lat Pulldown",
        exerciseIndex: 0,
        totalExercises: 4,
        doneSets: 2,
        totalSets: 12,
        restSeconds: 0,
        startedAtEpochMs: startedAt,
        elapsedSeconds: 3723, // 1:02:03
      },
      workoutName: "Back Workout",
      startedAtEpochMs: startedAt,
      nowEpochMs: startedAt + 3723 * 1000,
    });
    const model = createSampleWorkoutModel({
      liveTrack: {
        isLiveTracking: true,
        activeMode: "workout",
        snapshot: snap,
        liveSeconds: 3723,
        transport: tc.transport,
        lockScreenStatusText: tc.lockScreenStatusText,
        lockScreenReason: tc.lockScreenReason,
        stopLiveTrack: () => delegated.push("stop"),
        cycleLiveMode: () => delegated.push("cycle"),
      },
    });

    const tree = renderTree(runner.run(() => MemberWorkoutScreenView({ model })));
    const texts = collectText(tree);
    assert.equal(
      collectNodes(tree, (n) => n.props?.accessibilityLabel === "Live Track").length,
      0,
      "Manual Live Track button must not exist in controller mode either",
    );
    assert.ok(
      texts.some((t) => t.includes("Workout") && t.includes("1:02:03")),
      "Should render H:MM:SS live timer from external liveTrack state",
    );
    assert.ok(texts.includes(tc.expectedCaption), `Should render caption '${tc.expectedCaption}'`);
    const statusIcon = collectNodes(tree, (n) => n.type === "Ionicons" && n.props?.name === tc.expectedIcon)[0];
    assert.ok(statusIcon, `Should render status icon '${tc.expectedIcon}'`);

    collectNodes(
      tree,
      (n) => n.props?.accessibilityLabel === "Live track Workout. Tap to switch option",
    )[0].props.onPress();
    collectNodes(tree, (n) => n.props?.accessibilityLabel === "Stop Live Track")[0].props.onPress();

    assert.deepEqual(delegated, ["cycle", "stop"]);
    runner.unmount();
  }
});

test("11. MemberWorkoutScreenView: Light & Dark Mode surfaces, 8-color palette & Dual-UI isolation invariants", () => {
  for (const mode of [
    { isDark: false, expectedBg: "#F2F2F7", expectedCard: "#FFFFFF" },
    { isDark: true, expectedBg: "#000000", expectedCard: "#1C1C1E" },
  ]) {
    const runner = createHookRunner();
    const { MemberWorkoutScreenView, rn } = loadMobileWorkoutScreen({
      reactRuntime: runner.runtime,
      isDark: mode.isDark,
    });
    const tree = renderTree(runner.run(() => MemberWorkoutScreenView({ model: createSampleWorkoutModel() })));
    const safeArea = collectNodes(tree, (n) => n.type === "SafeAreaView")[0];
    assert.equal(rn.StyleSheet.flatten(safeArea.props.style).backgroundColor, mode.expectedBg);

    const cardViews = collectNodes(
      tree,
      (n) => n.type === "View" && rn.StyleSheet.flatten(n.props?.style).backgroundColor === mode.expectedCard,
    );
    assert.ok(cardViews.length > 0, `Expected surface cards using ${mode.expectedCard}`);
    runner.unmount();
  }

  const source = fs.readFileSync(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
    "utf8",
  );
  const allowedHex = new Set([
    "#F2F2F7",
    "#FFFFFF",
    "#000000",
    "#1C1C1E",
    "#E91E63",
    "#007AFF",
    "#34C759",
    "#FF3B30",
    "#FFF",
    "#000",
  ]);
  const foundHex = source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  const disallowed = [...new Set(foundHex.map((h) => h.toUpperCase()).filter((h) => !allowedHex.has(h)))];
  assert.deepEqual(disallowed, [], `Disallowed hex colors found: ${disallowed.join(", ")}`);

  const forbiddenPatterns = [
    /\buseQuery\b/,
    /\buseMutation\b/,
    /\bapiClient\b/,
    /expo-secure-store/,
    /expo-notifications/,
    /hooks\/useMember/,
    /hooks\/useWorkoutLiveTrack/,
  ];
  for (const pattern of forbiddenPatterns) {
    assert.equal(
      pattern.test(source),
      false,
      `MemberWorkoutScreen.tsx violates Dual-UI isolation (${pattern})`,
    );
  }
});

// ---------------------------------------------------------------------------
// 6. notificationDelivery.native.ts guard verification
// ---------------------------------------------------------------------------
test("12. notificationDelivery.native: guards workout_live_track actions so they do not hijack navigation", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "android" });
  let responseListener = null;

  const mockNotifications = {
    setNotificationHandler() {},
    setNotificationChannelAsync: async () => {},
    getPermissionsAsync: async () => ({ granted: false }),
    addNotificationReceivedListener: () => ({ remove() {} }),
    addNotificationResponseReceivedListener: (cb) => {
      responseListener = cb;
      return { remove() { responseListener = null; } };
    },
    addPushTokenListener: () => ({ remove() {} }),
    getLastNotificationResponseAsync: async () => null,
    setBadgeCountAsync: async () => {},
  };

  const mod = compileModule(path.join(srcDir, "services/notificationDelivery.native.ts"), (id) => {
    if (id === "react") return runner.runtime;
    if (id === "react-native") return rn;
    if (id === "@tanstack/react-query") {
      return { useQueryClient: () => ({ invalidateQueries: async () => {} }) };
    }
    if (id === "expo-constants") return { default: {} };
    if (id === "expo-notifications") return mockNotifications;
    if (id === "../hooks/useLiveNotifications") return { useLiveNotifications() {} };
    if (id === "../store/useAuthStore") {
      return { useAuthStore: { getState: () => ({ user: { id: "user-1" } }) } };
    }
    if (id === "./api/notifications") {
      return { notificationsApi: { markRead: async () => {}, unregisterDevice: async () => {} } };
    }
    return {};
  });

  const navigated = [];
  const navigation = { navigate: (screen) => navigated.push(screen) };
  runner.run(() => mod.useNotificationDelivery(navigation, "user-1", 0));
  assert.ok(responseListener, "Response listener should be registered");

  responseListener({
    actionIdentifier: "NEXT_METRIC",
    notification: { request: { content: { data: { kind: "workout_live_track" } } } },
  });
  responseListener({
    actionIdentifier: "STOP_LIVE_TRACK",
    notification: { request: { content: { data: { kind: "workout_live_track" } } } },
  });
  assert.deepEqual(navigated, []);

  responseListener({
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: { request: { content: { data: { kind: "workout_live_track" } } } },
  });
  assert.deepEqual(navigated, ["MemberWorkout"]);

  responseListener({
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: { request: { content: { data: { kind: "general" } } } },
  });
  assert.deepEqual(navigated, ["MemberWorkout", "Notifications"]);

  runner.unmount();
});
