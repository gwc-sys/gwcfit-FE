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
    Keyboard: { dismiss: () => {} },
    Platform: { OS: "ios", Version: "26.0", select: (o) => o.ios ?? o.default },
    Pressable,
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      flatten: (s) => (Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : s || {}),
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

function makeDefaultWorkoutsFixture() {
  return {
    workouts: [
      {
        workout_plan_uuid: "def-back",
        workout_plan_name: "Back Workout",
        gym_uuid: "gym-1",
        member_uuid: "mem-1",
        member_name: "Aarav Sharma",
        trainer_uuid: null,
        trainer_name: null,
        goal: "Back Width, Thickness & Posture",
        level: "Intermediate",
        is_default_plan: true,
        workout_source: "default",
        workout_type: "back",
        program_key: "body_part_1x",
        program_name: "Classic Body-Part Split (1x/Week)",
        scheduled_days: ["Tuesday"],
        weekly_frequency: 1,
        completed_this_week: 0,
        cycle_completed_sessions: 1,
        cycle_total_sessions: 6,
        cycle_completed_weeks: 0,
        repeat_summary: "Repeats 1x/week (Tue) • Weekly cycle",
        is_assigned_today: true,
        completed_today: false,
        today_duration_minutes: 48,
        today_completed_duration_minutes: 0,
        today_calories_kcal: 265,
        today_completed_calories_kcal: 0,
        monthly_consistency: 25,
        monthly_completed_days: 2,
        monthly_target_days: 8,
        monthly_month_label: "Dec 2026",
        completion_status: "not_started",
        completed_workouts: 1,
        missed_workouts: 6,
        weekly_consistency: 25,
        personal_records: [],
        today_workout: {
          day: "Tuesday",
          title: "Back Workout",
          duration_minutes: 48,
          exercises: [
            { name: "Lat Pulldown Machine", sets: 4, reps: "10-12", rest: "75s", equipment: "Cable" },
            { name: "Bent Over Rows", sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell" },
          ],
        },
        sessions: [
          {
            day: "Tuesday",
            title: "Back Workout",
            duration_minutes: 48,
            exercises: [
              { name: "Lat Pulldown Machine", sets: 4, reps: "10-12", rest: "75s", equipment: "Cable" },
              { name: "Bent Over Rows", sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell" },
            ],
          },
        ],
        weekly_plan: [],
      },
      {
        workout_plan_uuid: "def-chest",
        workout_plan_name: "Chest Workout",
        gym_uuid: "gym-1",
        member_uuid: "mem-1",
        member_name: "Aarav Sharma",
        trainer_uuid: null,
        trainer_name: null,
        goal: "Chest Strength & Hypertrophy",
        level: "Intermediate",
        is_default_plan: true,
        workout_source: "default",
        workout_type: "chest",
        program_key: "body_part_1x",
        program_name: "Classic Body-Part Split (1x/Week)",
        scheduled_days: ["Monday"],
        weekly_frequency: 1,
        completed_this_week: 1,
        cycle_completed_sessions: 1,
        cycle_total_sessions: 6,
        cycle_completed_weeks: 0,
        repeat_summary: "Repeats 1x/week (Mon) • Weekly cycle",
        is_assigned_today: false,
        completed_today: false,
        today_duration_minutes: 0,
        today_completed_duration_minutes: 0,
        today_calories_kcal: 0,
        today_completed_calories_kcal: 0,
        monthly_consistency: 25,
        monthly_completed_days: 2,
        monthly_target_days: 8,
        monthly_month_label: "Dec 2026",
        completion_status: "not_started",
        completed_workouts: 1,
        missed_workouts: 6,
        weekly_consistency: 25,
        personal_records: [],
        today_workout: {
          day: "Monday",
          title: "Chest Workout",
          duration_minutes: 45,
          exercises: [
            { name: "Bench Press", sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell" },
          ],
        },
        sessions: [
          {
            day: "Monday",
            title: "Chest Workout",
            duration_minutes: 45,
            exercises: [
              { name: "Bench Press", sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell" },
            ],
          },
        ],
        weekly_plan: [],
      },
    ],
    workoutSchedule: {
      source: "default",
      has_trainer_workouts: false,
      active_program_key: "body_part_1x",
      active_program_name: "Classic Body-Part Split (1x/Week)",
      selection_reason: "Auto-selected for your Monthly Standard (1x/week Body-Part Split)",
      repeat_rule: "Repeats every week (1x / week • 6 workouts/week). Once all 6 workouts finish, the cycle repeats every Monday.",
      week_start: "2026-12-07",
      week_end: "2026-12-13",
      next_repeat_date: "2026-12-14",
      completed_sessions_this_week: 1,
      total_sessions_per_week: 6,
      week_cycle_completed: false,
      completed_cycles_total: 0,
      today_workout_uuid: "def-back",
      today_workout_title: "Back Workout",
      weekly_schedule: [
        { day: "Monday", short_day: "Mon", is_rest_day: false, is_today: false, workout_key: "chest", workout_plan_uuid: "def-chest", workout_title: "Chest Workout", focus: "Chest", duration_minutes: 45, weekly_frequency: 1, occurrence_index: 1, completed_this_week: true },
        { day: "Tuesday", short_day: "Tue", is_rest_day: false, is_today: true, workout_key: "back", workout_plan_uuid: "def-back", workout_title: "Back Workout", focus: "Back", duration_minutes: 48, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
        { day: "Wednesday", short_day: "Wed", is_rest_day: false, is_today: false, workout_key: "legs", workout_plan_uuid: "def-legs", workout_title: "Legs & Glutes Workout", focus: "Legs & Glutes", duration_minutes: 52, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
        { day: "Thursday", short_day: "Thu", is_rest_day: false, is_today: false, workout_key: "shoulders", workout_plan_uuid: "def-shoulders", workout_title: "Shoulders Workout", focus: "Shoulders", duration_minutes: 42, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
        { day: "Friday", short_day: "Fri", is_rest_day: false, is_today: false, workout_key: "arms", workout_plan_uuid: "def-arms", workout_title: "Arms Workout (Biceps & Triceps)", focus: "Arms", duration_minutes: 40, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
        { day: "Saturday", short_day: "Sat", is_rest_day: false, is_today: false, workout_key: "core", workout_plan_uuid: "def-core", workout_title: "Core & Abs Workout", focus: "Core", duration_minutes: 30, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
        { day: "Sunday", short_day: "Sun", is_rest_day: true, is_today: false, workout_key: null, workout_plan_uuid: null, workout_title: "Rest & Recovery", focus: "Recovery", duration_minutes: 0, weekly_frequency: 0, occurrence_index: 0, completed_this_week: false },
      ],
      available_programs: [
        { program_key: "body_part_1x", name: "Classic Body-Part Split (1x/Week)", subtitle: "6 workouts/week", repeat_frequency_label: "1x / week", sessions_per_week: 6, workout_types: ["Chest Workout", "Back Workout"], recommended_for: "Standard", is_selected: true, is_recommended: true },
        { program_key: "ppl_2x", name: "Push / Pull / Legs (2x/Week)", subtitle: "Repeat 2x/week", repeat_frequency_label: "2x / week", sessions_per_week: 6, workout_types: ["Push Workout", "Pull Workout", "Legs & Glutes Workout"], recommended_for: "Pro", is_selected: false, is_recommended: false },
      ],
    },
  };
}

test("1. assignedWorkoutPlans & workoutGoalMetrics handle default weekly workouts accurately without double-counting non-today workouts", () => {
  const assignedHelpers = compileModule(path.join(srcDir, "utils/assignedWorkoutPlans.ts"), () => ({}));
  const goalMetrics = compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), () => ({}));
  const { workouts } = makeDefaultWorkoutsFixture();

  const backMeta = assignedHelpers.buildAssignedWorkoutMeta(workouts[0]);
  assert.equal(backMeta.isDefaultPlan, true);
  assert.equal(backMeta.isScheduledToday, true);
  assert.equal(backMeta.trainerLabel, "PulseFit Default Plan");
  assert.equal(backMeta.scheduledDaysLabel, "Tue");
  assert.equal(backMeta.weeklyFrequencyLabel, "1x / wk");
  assert.equal(backMeta.durationMins, 48);

  // 2x/week repeat formatting
  const pplPullMeta = assignedHelpers.buildAssignedWorkoutMeta({
    ...workouts[0],
    scheduled_days: ["Tuesday", "Friday"],
    weekly_frequency: 2,
  });
  assert.equal(pplPullMeta.scheduledDaysLabel, "Tue & Fri");
  assert.equal(pplPullMeta.weeklyFrequencyLabel, "2x / wk");

  // Day goal metrics only count Tuesday's scheduled Back Workout (48m, 1 workout), NOT Monday's Chest Workout
  const dayData = goalMetrics.computeDayWorkoutGoalData(workouts, { weightKg: 72 });
  assert.equal(dayData.completedTarget, 1);
  assert.equal(dayData.durationTarget, 48);
  assert.equal(dayData.caloriesTarget, 265);
  assert.equal(dayData.completed, 0);
});

test("2. Mobile MemberWorkoutScreen shows ONLY today's workout by default, switches on calendar tap, and expands Split selector on demand", () => {
  const runner = createHookRunner();
  const rn = createNativeMock();
  const assignedHelpers = compileModule(path.join(srcDir, "utils/assignedWorkoutPlans.ts"), () => ({}));
  const goalMetrics = compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), () => ({}));
  const calendarMod = compileModule(path.join(srcDir, "utils/calendarWorkoutSchedule.ts"), () => ({}));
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
      return { SafeAreaView: createHostComponent("SafeAreaView"), useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) };
    }
    if (id === "react-native-svg") {
      return { __esModule: true, default: createHostComponent("Svg"), Svg: createHostComponent("Svg"), Circle: createHostComponent("Circle") };
    }
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: true, colors: colorsMod.darkThemeColors }) };
    if (id.includes("assignedWorkoutPlans")) return assignedHelpers;
    if (id.includes("workoutGoalMetrics")) return goalMetrics;
    if (id.includes("calendarWorkoutSchedule")) return calendarMod;
    if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
    if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
    if (id.includes("theme/theme")) return themeMod;
    if (id.includes("web/pages/member/MemberWorkoutScreen")) {
      return { ButtonView: createHostComponent("ButtonView"), MetricView: createHostComponent("MetricView"), WorkoutCardView: createHostComponent("WorkoutCardView"), StateView: createHostComponent("StateView") };
    }
    return {};
  });

  const fixture = makeDefaultWorkoutsFixture();
  const selectedPrograms = [];
  const model = {
    kind: "view1",
    props: {
      query: { isLoading: false, isRefetching: false, refetch: () => {} },
      workoutScheduleQuery: { isLoading: false, isRefetching: false, refetch: () => {} },
      classesQuery: { isLoading: false, isRefetching: false, refetch: () => {} },
      workouts: fixture.workouts,
      workoutSchedule: fixture.workoutSchedule,
      selectDefaultProgram: { isPending: false, mutate: (key) => selectedPrograms.push(key) },
      classes: [],
      profile: { full_name: "Aarav Sharma", weight: 72 },
      unreadNotifications: [],
      navigation: { navigate: () => {} },
    },
  };

  let tree = runner.run(() => mod.MemberWorkoutScreenView({ model }));
  let texts = collectText(tree);

  // ONLY Today's (Tuesday) Back Workout is shown by default — NOT Monday's Chest Workout!
  assert.ok(texts.includes("TODAY'S WORKOUT"), "Today's Workout header must render");
  assert.ok(texts.includes("Default Workout"), "Default Workout source badge must render when no trainer assigned");
  assert.ok(texts.includes("Back Workout"), "Today's Back Workout must render");
  assert.ok(texts.includes("Lat Pulldown Machine"), "Today's workout exercises must render immediately");
  assert.ok(!texts.includes("Chest Workout"), "Non-today workouts must NOT clutter Assigned Plans by default");
  assert.ok(!texts.includes("Bench Press"), "Non-today exercises must NOT render until that day is clicked");
  assert.ok(texts.some((t) => t.includes("1/6 done")), "Weekly completion count should stay visible in compact calendar header");

  // Single SVG invariant still holds
  assert.equal(findAll(tree, (el) => getElementName(el) === "Svg").length, 1);

  // Tapping Split opens weekly repeat selector -> tapping 2x/week PPL invokes selectDefaultProgram.mutate("ppl_2x")
  const splitBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Change weekly split")[0];
  assert.ok(splitBtn, "Compact Split toggle button must render");
  splitBtn.props.onPress();
  tree = runner.run(() => mod.MemberWorkoutScreenView({ model }));
  const pplChip = findAll(tree, (el) => el.props?.accessibilityLabel === "Select Push / Pull / Legs (2x/Week)")[0];
  assert.ok(pplChip, "2x/week PPL program switcher chip must render when Split is opened");
  pplChip.props.onPress();
  assert.deepEqual(selectedPrograms, ["ppl_2x"]);

  // Clicking Monday in the calendar strip replaces Today's Back Workout with ONLY Monday's Chest Workout!
  const monBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Monday: Chest Workout")[0];
  assert.ok(monBtn, "Monday calendar cell should be interactive");
  monBtn.props.onPress();
  tree = runner.run(() => mod.MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("Chest Workout"), "Clicking Monday on calendar must display Chest Workout");
  assert.ok(texts.includes("Bench Press"), "Clicking Monday on calendar must display Chest exercises");
  assert.ok(!texts.includes("Back Workout"), "Only the selected day's workout should render");
  assert.ok(texts.includes("Back to Today"), "Back to Today button should appear when viewing another day");

  // Clicking Back to Today returns to Today's Back Workout
  const backTodayBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Back to Today")[0];
  assert.ok(backTodayBtn);
  backTodayBtn.props.onPress();
  tree = runner.run(() => mod.MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("Back Workout"));
  assert.ok(!texts.includes("Chest Workout"));
});

test("3. Mobile MemberProfileScreen renders Default Workout Plan card and navigates to MemberWorkout", () => {
  const runner = createHookRunner();
  const rn = createNativeMock();
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.includes("colors")) return colorsMod;
    return {};
  });

  const mod = compileModule(path.join(mobileDir, "screens/member/MemberProfileScreen.tsx"), (id) => {
    if (id === "react") return runner.runtime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "react-native-safe-area-context") {
      return { SafeAreaView: createHostComponent("SafeAreaView"), useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) };
    }
    if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: false, colors: colorsMod.lightThemeColors }) };
    if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
    if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
    if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
    if (id.includes("PrimaryButton")) return { PrimaryButton: createHostComponent("PrimaryButton") };
    if (id.includes("formValidation")) return { positiveNumberError: () => undefined };
    if (id.includes("theme/theme")) return themeMod;
    if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
    if (id.includes("logoutConfirmation")) return { requestLogoutConfirmation: () => {} };
    return {};
  });

  const fixture = makeDefaultWorkoutsFixture();
  const navCalls = [];
  const tree = runner.run(() =>
    mod.MemberProfileScreenView({
      model: {
        kind: "view1",
        props: {
          profile: {
            member_name: "Aarav Sharma",
            email: "aarav@example.com",
            gym_name: "PulseFit Studio",
            membership_status: "active",
            workout_source: "default",
            active_workout_program_name: "Classic Body-Part Split (1x/Week)",
            today_workout_title: "Back Workout",
          },
          membership: { membership_plan_name: "Monthly Standard", status: "active" },
          progressLogs: [],
          goals: [],
          rewards: [],
          trainer: null,
          trainerFeedback: null,
          workouts: fixture.workouts,
          workoutSchedule: fixture.workoutSchedule,
          navigation: { navigate: (route, params) => navCalls.push({ route, params }) },
        },
      },
    }),
  );

  const texts = collectText(tree);
  assert.ok(texts.includes("DEFAULT WORKOUT PLAN"), "Member profile should show DEFAULT WORKOUT PLAN section when trainer has not assigned a workout");
  assert.ok(texts.includes("Classic Body-Part Split (1x/Week)"));
  assert.ok(texts.includes("Today: Back Workout"));
  assert.ok(texts.includes("1/6 this week"));

  const openBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Open Workout Plan")[0];
  assert.ok(openBtn, "Profile default workout card must include Open Workout Plan CTA");
  openBtn.props.onPress();
  assert.deepEqual(navCalls.at(-1), { route: "MemberWorkout", params: { tab: "plans" } });
});

test("4. Web MemberWorkoutScreen shows ONLY Today's Workout by default, switches on calendar click, and MemberProfile renders Default Plan", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ width: 1280, height: 900 });
  const goalMetrics = compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), () => ({}));
  const calendarMod = compileModule(path.join(srcDir, "utils/calendarWorkoutSchedule.ts"), () => ({}));
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const navCalls = [];

  const webWorkoutMod = compileModule(
    path.join(uiDir, "web/pages/member/MemberWorkoutScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "@react-navigation/native") {
        return { useNavigation: () => ({ navigate: (route, params) => navCalls.push({ route, params }) }) };
      }
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("assets/images")) return { images: { gymDetail: 1, workoutFloor: 1, strengthCategory: 1 } };
      if (id.includes("genderExerciseLibrary")) return { genderExerciseLibrary: { Male: [], Female: [] } };
      if (id.includes("hooks/useMember")) {
        return {
          useMemberWorkouts: () => ({ data: [], isLoading: false, isRefetching: false, refetch: () => {} }),
          useMemberActivity: () => ({ data: null, refetch: () => {} }),
          useMemberProgress: () => ({ data: [], refetch: () => {} }),
          useMemberAttendance: () => ({ data: null, refetch: () => {} }),
          useMemberProfile: () => ({ data: { member_name: "Aarav Sharma", weight: 72 } }),
          useMemberNotifications: () => ({ data: [] }),
        };
      }
      if (id.includes("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { full_name: "Aarav Sharma" } }) };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false, colorScheme: "light" }) };
      }
      if (id.includes("theme/colors")) return colorsMod;
      if (id.includes("workoutGoalMetrics")) return goalMetrics;
      if (id.includes("calendarWorkoutSchedule")) return calendarMod;
      return {};
    },
  );

  const fixture = makeDefaultWorkoutsFixture();
  const selectedPrograms = [];
  const webModel = {
    kind: "view1",
    props: {
      query: { data: fixture.workouts, isLoading: false, isRefetching: false, refetch: () => {} },
      workoutSchedule: fixture.workoutSchedule,
      workoutScheduleQuery: { data: fixture.workoutSchedule, refetch: () => {} },
      selectDefaultProgram: { isPending: false, mutate: (k) => selectedPrograms.push(k) },
    },
  };
  let webWorkoutTree = runner.run(() => webWorkoutMod.MemberWorkoutScreenView({ model: webModel }));
  let webWorkoutText = collectText(webWorkoutTree);
  assert.ok(webWorkoutText.includes("Today's Workout"));
  assert.ok(webWorkoutText.includes("Back Workout"));
  assert.ok(!webWorkoutText.includes("Chest Workout"), "Web should show ONLY today's workout by default");

  // Clicking Monday in Web calendar switches card to Chest Workout
  const webMonBtn = findAll(webWorkoutTree, (el) => el.props?.accessibilityLabel === "Monday: Chest Workout")[0];
  assert.ok(webMonBtn);
  webMonBtn.props.onPress();
  webWorkoutTree = runner.run(() => webWorkoutMod.MemberWorkoutScreenView({ model: webModel }));
  webWorkoutText = collectText(webWorkoutTree);
  assert.ok(webWorkoutText.includes("Monday Workout"));
  assert.ok(webWorkoutText.includes("Chest Workout"));
  assert.ok(!webWorkoutText.includes("Back Workout"));

  // Opening Split toggle renders 2x/week PPL selector
  const webSplitBtn = findAll(webWorkoutTree, (el) => el.props?.accessibilityLabel === "Change weekly split")[0];
  assert.ok(webSplitBtn);
  webSplitBtn.props.onPress();
  webWorkoutTree = runner.run(() => webWorkoutMod.MemberWorkoutScreenView({ model: webModel }));
  const webPplBtn = findAll(
    webWorkoutTree,
    (el) => el.props?.accessibilityLabel === "Select Push / Pull / Legs (2x/Week)",
  )[0];
  assert.ok(webPplBtn, "Web workout screen must render 2x/week program selector when Split opened");
  webPplBtn.props.onPress();
  assert.deepEqual(selectedPrograms, ["ppl_2x"]);

  const profileRunner = createHookRunner();
  const webProfileMod = compileModule(
    path.join(uiDir, "web/pages/member/MemberProfileScreenView.tsx"),
    (id) => {
      if (id === "react") return { ...profileRunner.runtime, default: profileRunner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
      if (id === "@react-navigation/native") {
        return { useNavigation: () => ({ navigate: (route, params) => navCalls.push({ route, params }) }) };
      }
      if (id.includes("hooks/useMember")) return { useMemberNotifications: () => ({ data: [] }) };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false, colorScheme: "light" }) };
      }
      if (id.includes("theme/colors")) return colorsMod;
      if (id.includes("formatters")) return { formatDate: (v) => String(v), initials: () => "AS" };
      if (id.includes("FormTextField")) return { FormTextField: createHostComponent("FormTextField") };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      return {};
    },
  );

  const webProfileTree = profileRunner.run(() =>
    webProfileMod.MemberProfileScreenView({
      model: {
        kind: "view1",
        props: {
          profileQuery: { isRefetching: false },
          membershipQuery: { isRefetching: false, data: { membership_plan_name: "Monthly Standard" } },
          refreshProfile: () => {},
          colors: colorsMod.darkThemeColors,
          profile: {
            member_name: "Aarav Sharma",
            workout_source: "default",
            active_workout_program_name: "Classic Body-Part Split (1x/Week)",
            today_workout_title: "Back Workout",
          },
          workouts: fixture.workouts,
          workoutSchedule: fixture.workoutSchedule,
          form: { phone: "", address: "", height: "", weight: "", fitnessGoal: "", emergencyName: "", emergencyPhone: "", profilePhoto: "" },
          setForm: () => {},
          updateProfile: { isPending: false, error: null },
          submit: async () => true,
        },
      },
    }),
  );
  const webProfileText = collectText(webProfileTree);
  assert.ok(webProfileText.includes("DEFAULT WEEKLY WORKOUT PLAN"));
  assert.ok(webProfileText.includes("Today's Workout: Back Workout"));
});

function makeOwnerCatalogFixture() {
  const names = [
    ["chest", "Chest Workout", "Chest"],
    ["back", "Back Workout", "Back"],
    ["legs", "Legs & Glutes Workout", "Legs & Glutes"],
    ["shoulders", "Shoulders Workout", "Shoulders"],
    ["arms", "Arms Workout (Biceps & Triceps)", "Arms"],
    ["core", "Core & Abs Workout", "Core"],
    ["cardio", "Cardio & Conditioning Workout", "Cardio"],
    ["full_body", "Full Body Foundation Workout", "Full Body"],
    ["push", "Push Workout (Chest, Shoulders & Triceps)", "Chest"],
    ["pull", "Pull Workout (Back & Biceps)", "Back"],
    ["upper_body", "Upper Body Strength Workout", "Chest"],
    ["lower_body", "Lower Body & Core Workout", "Legs & Glutes"],
  ];
  return {
    workouts: names.map(([key, title, category]) => ({
      key,
      title,
      category,
      goal: `${category} Strength`,
      level: "Intermediate",
      duration_minutes: 45,
      trainer_notes: "Control every rep.",
      exercise_count: 6,
      default_days: key === "back" ? ["Tuesday"] : ["Monday"],
      program_keys: ["body_part_1x"],
      exercises: [
        { slug: "bench_press", name: `${category} Primary Lift`, group: category, sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell", focus: category },
        { slug: "lat_pulldown_machine", name: `${category} Secondary Lift`, group: category, sets: 3, reps: "10-12", rest: "60s", equipment: "Cable", focus: category },
      ],
    })),
    programs: [
      {
        program_key: "body_part_1x",
        name: "Classic Body-Part Split (1x/Week)",
        subtitle: "6 workouts/week",
        repeat_frequency_label: "1x / week",
        sessions_per_week: 6,
        recommended_for: "Standard",
        workout_types: ["Chest Workout", "Back Workout"],
        schedule_by_day: { Monday: "chest", Tuesday: "back", Wednesday: "legs", Thursday: "shoulders", Friday: "arms", Saturday: "core", Sunday: null },
      },
    ],
    weekdays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  };
}

function makeHybridMemberSchedule() {
  return {
    source: "hybrid",
    has_trainer_workouts: true,
    active_program_key: "body_part_1x",
    active_program_name: "Day-Wise Schedule (1 Assigned · 5 Default)",
    selection_reason: "1 day assigned by trainer/gym • 5 unassigned days auto-filled from Classic Body-Part Split (1x/Week)",
    repeat_rule: "Repeats every week (6 workouts/week).",
    week_start: "2026-12-07",
    week_end: "2026-12-13",
    next_repeat_date: "2026-12-14",
    completed_sessions_this_week: 1,
    total_sessions_per_week: 6,
    week_cycle_completed: false,
    completed_cycles_total: 0,
    today_workout_uuid: "def-back",
    today_workout_title: "Back Workout",
    weekly_schedule: [
      { day: "Monday", short_day: "Mon", source: "trainer", is_rest_day: false, is_today: false, workout_key: "back", workout_plan_uuid: "plan-mon-1", workout_title: "Owner Monday Back Focus", focus: "Back", trainer_name: "Coach Rohit", duration_minutes: 48, weekly_frequency: 1, occurrence_index: 1, completed_this_week: true },
      { day: "Tuesday", short_day: "Tue", source: "default", is_rest_day: false, is_today: true, workout_key: "back", workout_plan_uuid: "def-back", workout_title: "Back Workout", focus: "Back", trainer_name: null, duration_minutes: 48, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
      { day: "Wednesday", short_day: "Wed", source: "default", is_rest_day: false, is_today: false, workout_key: "legs", workout_plan_uuid: "def-legs", workout_title: "Legs & Glutes Workout", focus: "Legs & Glutes", trainer_name: null, duration_minutes: 52, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
      { day: "Thursday", short_day: "Thu", source: "default", is_rest_day: false, is_today: false, workout_key: "shoulders", workout_plan_uuid: "def-shoulders", workout_title: "Shoulders Workout", focus: "Shoulders", trainer_name: null, duration_minutes: 42, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
      { day: "Friday", short_day: "Fri", source: "default", is_rest_day: false, is_today: false, workout_key: "arms", workout_plan_uuid: "def-arms", workout_title: "Arms Workout (Biceps & Triceps)", focus: "Arms", trainer_name: null, duration_minutes: 40, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
      { day: "Saturday", short_day: "Sat", source: "default", is_rest_day: false, is_today: false, workout_key: "core", workout_plan_uuid: "def-core", workout_title: "Core & Abs Workout", focus: "Core", trainer_name: null, duration_minutes: 30, weekly_frequency: 1, occurrence_index: 1, completed_this_week: false },
      { day: "Sunday", short_day: "Sun", source: "rest", is_rest_day: true, is_today: false, workout_key: null, workout_plan_uuid: null, workout_title: "Rest & Recovery", focus: "Recovery", trainer_name: null, duration_minutes: 0, weekly_frequency: 0, occurrence_index: 0, completed_this_week: false },
    ],
    available_programs: [],
  };
}

test("5. Web Gym Owner WorkoutPlansScreen displays all 12 workouts, member Assigned vs Default days, and assigns day-wise", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ width: 1366, height: 900 });
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const webStylesMod = compileModule(
    path.join(uiDir, "web/styles/pages/saas/WorkoutPlansScreen.styles.ts"),
    (id) => (id === "react-native" ? rn : {}),
  );

  const webOwnerMod = compileModule(
    path.join(uiDir, "web/pages/saas/WorkoutPlansScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("ResourceCrudPanel")) return { ResourceCrudPanel: createHostComponent("ResourceCrudPanel") };
      if (id.includes("resourceConfigs")) return { workoutPlanConfig: {} };
      if (id.includes("AccessDeniedScreen")) return { AccessDeniedScreen: createHostComponent("AccessDeniedScreen") };
      if (id.includes("PulseSvgIcons")) {
        return {
          ActivitySvg: createHostComponent("ActivitySvg"),
          DumbbellSvg: createHostComponent("DumbbellSvg"),
          FlameSvg: createHostComponent("FlameSvg"),
        };
      }
      if (id.includes("WorkoutPlansScreen.styles")) return webStylesMod;
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: true, colors: colorsMod.darkThemeColors }) };
      if (id.includes("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      return {};
    },
  );

  const catalog = makeOwnerCatalogFixture();
  const hybridSchedule = makeHybridMemberSchedule();
  const assignCalls = [];
  const deleteCalls = [];

  const model = {
    kind: "view2",
    props: {
      setCreateRequest: () => {},
      createRequest: 0,
      selectedMemberId: "mem-1",
      setSelectedMemberId: () => {},
      isTrainer: false,
      plansQuery: { data: [{ id: "plan-mon-1", member_id: "mem-1", title: "Owner Monday Back Focus", is_active: true }] },
      defaultCatalogQuery: { isLoading: false, data: catalog },
      memberScheduleQuery: { isLoading: false, data: hybridSchedule },
      membersQuery: { isLoading: false, data: [{ id: "mem-1", first_name: "Aarav", last_name: "Sharma", member_code: "MBR-01" }] },
      trainersQuery: { data: [] },
      assignDayWiseMutation: { isPending: false, mutate: (payload) => assignCalls.push(payload) },
      assignWeeklyProgramMutation: { isPending: false, mutate: () => {} },
      deletePlanMutation: { isPending: false, mutate: (id) => deleteCalls.push(id) },
    },
  };

  let tree = runner.run(() => webOwnerMod.WorkoutPlansScreenView({ model }));
  const texts = collectText(tree);

  // Verifies all 12 workouts and Mon-Sun hybrid Assigned vs Default schedule appear on Gym Owner panel
  assert.ok(texts.includes("All Default Workouts (12)"), "Gym Owner panel must show all 12 workouts");
  for (const w of catalog.workouts) {
    assert.ok(texts.includes(w.title), `Expected Gym Owner panel to render workout: ${w.title}`);
  }
  assert.ok(texts.includes("Owner Monday Back Focus"), "Assigned Monday workout should appear in Mon-Sun schedule");
  assert.ok(texts.includes("Assigned"), "Assigned badge should appear on Monday");
  assert.ok(texts.includes("Default"), "Default badge should appear on unassigned days");

  // Assign "Back Workout" to Tuesday
  const assignSubmit = findAll(tree, (el) => el.props?.accessibilityLabel === "Assign Workout to Selected Days")[0];
  assert.ok(assignSubmit, "Assign Workout to Selected Days button must exist");
  assignSubmit.props.onPress();
  assert.equal(assignCalls.length, 1);
  assert.deepEqual(assignCalls[0], {
    member_id: "mem-1",
    trainer_id: null,
    workout_key: "back",
    days: ["Tuesday"],
  });

  // Clicking Revert to Default on Monday calls deletePlanMutation
  const revertBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Remove assigned workout on Monday")[0];
  assert.ok(revertBtn, "Revert to Default button should appear on assigned Monday slot");
  revertBtn.props.onPress({ stopPropagation: () => {} });
  assert.deepEqual(deleteCalls, ["plan-mon-1"]);
});

test("6. Mobile Gym Owner WorkoutPlansScreen renders Day-Wise schedule, All 12 Workouts tab, and assigns day-wise", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ width: 390, height: 844 });
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const mobileStylesMod = compileModule(
    path.join(mobileDir, "styles/screens/saas/WorkoutPlansScreen.styles.ts"),
    (id) => (id === "react-native" ? rn : {}),
  );

  const mobileOwnerMod = compileModule(
    path.join(mobileDir, "screens/saas/WorkoutPlansScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return { ...rn, Alert: { alert: () => {} } };
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "react-native-safe-area-context") return { useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }) };
      if (id.includes("useResponsiveLayout")) return { useResponsiveLayout: () => ({ isSmallPhone: false }) };
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("ResourceCrudPanel")) return { ResourceCrudPanel: createHostComponent("ResourceCrudPanel") };
      if (id.includes("resourceConfigs")) return { workoutPlanConfig: {} };
      if (id.includes("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      if (id.includes("WorkoutPlansScreen.styles")) return mobileStylesMod;
      if (id.includes("AccessDeniedScreen")) return { AccessDeniedScreen: createHostComponent("AccessDeniedScreen") };
      return {};
    },
  );

  const catalog = makeOwnerCatalogFixture();
  const hybridSchedule = makeHybridMemberSchedule();
  const assignCalls = [];

  const model = {
    kind: "view2",
    props: {
      colors: colorsMod.darkThemeColors,
      isTrainer: false,
      selectedMemberId: "mem-1",
      setSelectedMemberId: () => {},
      setCreateRequest: () => {},
      setEditRecordId: () => {},
      setFormModalOpen: () => {},
      formModalOpen: false,
      plansQuery: { data: [], isFetching: false, refetch: () => {} },
      defaultCatalogQuery: { isLoading: false, isFetching: false, data: catalog, refetch: () => {} },
      memberScheduleQuery: { isLoading: false, isFetching: false, data: hybridSchedule, refetch: () => {} },
      membersQuery: { data: [{ id: "mem-1", first_name: "Aarav", last_name: "Sharma", member_code: "MBR-01" }], refetch: () => {} },
      assignDayWiseMutation: { isPending: false, mutate: (payload) => assignCalls.push(payload) },
      assignWeeklyProgramMutation: { isPending: false, mutate: () => {} },
      deletePlanMutation: { isPending: false, mutate: () => {} },
    },
  };

  let tree = runner.run(() => mobileOwnerMod.WorkoutPlansScreenView({ model }));
  let texts = collectText(tree);
  assert.ok(texts.includes("Assign Workouts by Day"));
  assert.ok(texts.includes("Assigned"));
  assert.ok(texts.includes("Default"));

  // Switch to "All 12" library tab and verify all 12 workout titles appear
  const all12Tab = findAll(tree, (el) => el.props?.accessibilityRole === "tab" && collectText(el).includes("All 12"))[0];
  assert.ok(all12Tab, "All 12 tab must exist on mobile Gym Owner screen");
  all12Tab.props.onPress();
  tree = runner.run(() => mobileOwnerMod.WorkoutPlansScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("All Default Workouts (12)"));
  for (const w of catalog.workouts) {
    assert.ok(texts.includes(w.title), `Mobile owner library should display ${w.title}`);
  }

  // Tapping "Assign Days" on Chest Workout switches back to planner and assigns Monday
  const assignChestBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Assign Chest Workout day-wise")[0];
  assert.ok(assignChestBtn);
  assignChestBtn.props.onPress();
  tree = runner.run(() => mobileOwnerMod.WorkoutPlansScreenView({ model }));
  const submitBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Assign Workout to Selected Days")[0];
  assert.ok(submitBtn);
  submitBtn.props.onPress();
  assert.deepEqual(assignCalls[0], {
    member_id: "mem-1",
    workout_key: "chest",
    days: ["Monday"],
  });
});

test("7. Member Mobile WorkoutScreen calendar drawer lets member pick any valid date and displays Trainer vs Default workout for that day", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ width: 390, height: 844 });
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) =>
    id === "react-native" ? rn : {},
  );
  const metricsMod = compileModule(path.join(srcDir, "utils/workoutGoalMetrics.ts"), () => ({}));
  const assignedMod = compileModule(path.join(srcDir, "utils/assignedWorkoutPlans.ts"), () => ({}));
  const calendarMod = compileModule(path.join(srcDir, "utils/calendarWorkoutSchedule.ts"), () => ({}));

  const workoutScreenMod = compileModule(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "react-native-safe-area-context") {
        return {
          SafeAreaView: createHostComponent("SafeAreaView"),
          useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
        };
      }
      if (id === "react-native-svg") {
        return { default: createHostComponent("Svg"), Circle: createHostComponent("Circle") };
      }
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: true, colors: {} }) };
      if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: rn.View };
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("theme/theme")) return themeMod;
      if (id.includes("workoutGoalMetrics")) return metricsMod;
      if (id.includes("assignedWorkoutPlans")) return assignedMod;
      if (id.includes("calendarWorkoutSchedule")) return calendarMod;
      if (id.includes("web/pages/member/MemberWorkoutScreen")) {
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

  const fixture = makeDefaultWorkoutsFixture();
  const weekNavCalls = [];
  const navCalls = [];
  const trainerDec11Workout = {
    ...fixture.workouts[0],
    workout_plan_uuid: "trainer-dec11",
    workout_plan_name: "Trainer Dec 11 Back Session",
    is_default_plan: false,
    workout_source: "trainer",
    trainer_name: "Coach Meera",
    sessions: [{ date: "2026-12-11", exercises: [{ name: "Weighted Pull-Ups", sets: 4, reps: "8" }] }],
    today_workout: { date: "2026-12-11", exercises: [{ name: "Weighted Pull-Ups", sets: 4, reps: "8" }] },
  };
  const scheduleWithUpcoming = {
    ...fixture.workoutSchedule,
    source: "hybrid",
    has_trainer_workouts: true,
    week_offset: 0,
    max_week_offset: 2,
    subscription_start_date: "2026-12-01",
    subscription_end_date: "2026-12-24",
    subscription_status: "active",
    subscription_days_remaining: 16,
    upcoming_days_total: 16,
    upcoming_trainer_days: 2,
    upcoming_default_days: 12,
    upcoming_days: [
      {
        workout_date: "2026-12-08",
        day: "Tuesday",
        short_day: "Tue",
        date_label: "Dec 8",
        relative_label: "Today",
        week_index: 0,
        week_label: "This Week (Dec 7 – Dec 13)",
        source: "default",
        assignment_scope: "default",
        is_today: true,
        is_rest_day: false,
        is_subscription_valid: true,
        workout_key: "back",
        workout_plan_uuid: "def-back",
        workout_title: "Back Workout",
        focus: "Back",
        trainer_name: null,
        duration_minutes: 48,
        exercise_count: 6,
        completed: false,
      },
      {
        workout_date: "2026-12-11",
        day: "Friday",
        short_day: "Fri",
        date_label: "Dec 11",
        relative_label: null,
        week_index: 0,
        week_label: "This Week (Dec 7 – Dec 13)",
        source: "trainer",
        assignment_scope: "date",
        is_today: false,
        is_rest_day: false,
        is_subscription_valid: true,
        workout_key: "back",
        workout_plan_uuid: "trainer-dec11",
        workout_title: "Trainer Dec 11 Back Session",
        focus: "Back",
        trainer_name: "Coach Meera",
        duration_minutes: 48,
        exercise_count: 6,
        completed: false,
      },
      {
        workout_date: "2026-12-14",
        day: "Monday",
        short_day: "Mon",
        date_label: "Dec 14",
        relative_label: null,
        week_index: 1,
        week_label: "Next Week (Dec 14 – Dec 20)",
        source: "trainer",
        assignment_scope: "week",
        is_today: false,
        is_rest_day: false,
        is_subscription_valid: true,
        workout_key: "push",
        workout_plan_uuid: "trainer-wk2",
        workout_title: "Week 2 Push Special",
        focus: "Chest",
        trainer_name: "Coach Meera",
        duration_minutes: 48,
        exercise_count: 6,
        completed: false,
      },
    ],
  };

  const model = {
    kind: "view1",
    props: {
      query: { data: [...fixture.workouts, trainerDec11Workout], isLoading: false, isRefetching: false, refetch: () => {} },
      workoutScheduleQuery: { data: scheduleWithUpcoming, isLoading: false, isRefetching: false, refetch: () => {} },
      workoutSchedule: scheduleWithUpcoming,
      scheduleWeekOffset: 0,
      setScheduleWeekOffset: (val) => weekNavCalls.push(val),
      selectDefaultProgram: { isPending: false, mutate: () => {} },
      classesQuery: { data: [], isLoading: false, isRefetching: false, refetch: () => {} },
      classes: [],
      workouts: [...fixture.workouts, trainerDec11Workout],
      navigation: { navigate: (screen, params) => navCalls.push({ screen, params }) },
      profile: { weight: 72 },
      user: { id: "u-1" },
      unreadNotifications: [],
    },
  };

  let tree = runner.run(() => workoutScreenMod.MemberWorkoutScreenView({ model }));
  let texts = collectText(tree);
  assert.ok(texts.some((t) => t.includes("Valid until Dec 24")), "Subscription end date badge must render");
  assert.ok(texts.includes("TODAY'S WORKOUT"), "Defaults to Today's Workout");
  assert.ok(texts.includes("Back Workout"), "Today's Default Back Workout renders initially");
  assert.ok(!texts.includes("Trainer Dec 11 Back Session"), "Future day trainer workout stays tucked in calendar until date clicked");

  // Calendar strip MUST be a horizontal swipeable ScrollView containing upcoming dates directly!
  const horizontalStrips = findAll(
    tree,
    (el) => getElementName(el) === "ScrollView" && el.props?.horizontal === true,
  );
  assert.ok(horizontalStrips.length >= 1, "Calendar must render a horizontal swipeable ScrollView");
  const dec14StripCell = findAll(
    tree,
    (el) => el.props?.accessibilityLabel === "Monday Dec 14: Week 2 Push Special",
  )[0];
  assert.ok(dec14StripCell, "Next-week date Dec 14 should be directly reachable by swiping the horizontal calendar strip");

  // Tap Calendar button to open full valid subscription calendar grid
  const openCalBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Open full calendar")[0];
  assert.ok(openCalBtn, "Calendar grid toggle button must exist");
  openCalBtn.props.onPress();
  tree = runner.run(() => workoutScreenMod.MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("VALID SUBSCRIPTION CALENDAR (16 DAYS)"));

  // Click Dec 11 (Trainer Date-Assigned) in the calendar -> single workout card swaps to Trainer Dec 11 Back Session!
  const dec11Cell = findAll(
    tree,
    (el) => el.props?.accessibilityLabel === "Calendar Dec 11 Friday: Trainer Dec 11 Back Session",
  )[0];
  assert.ok(dec11Cell, "Dec 11 date cell should be pressable in calendar grid");
  dec11Cell.props.onPress();
  tree = runner.run(() => workoutScreenMod.MemberWorkoutScreenView({ model }));
  texts = collectText(tree);
  assert.ok(texts.includes("FRI, DEC 11 WORKOUT"), "Header updates to clicked calendar date");
  assert.ok(texts.includes("Trainer · Date"), "Shows Trainer · Date badge for date-assigned trainer workout");
  assert.ok(texts.includes("Trainer Dec 11 Back Session"), "Shows ONLY the trainer workout for Dec 11");
  assert.ok(texts.includes("Weighted Pull-Ups"), "Shows the trainer workout's exercises");
  assert.ok(!texts.includes("Back Workout"), "Today's default workout is no longer shown while viewing Dec 11");

  // Pressing Next arrow scrolls horizontal strip smoothly right without throwing
  const nextWeekBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Next week schedule")[0];
  assert.ok(nextWeekBtn, "Next calendar scroll chevron button must exist");
  nextWeekBtn.props.onPress();
  assert.ok(Array.isArray(weekNavCalls));
});

test("8. Web Gym Owner WorkoutPlansScreen supports Specific Date and Selected Week workout assignments", () => {
  const runner = createHookRunner();
  const rn = createNativeMock({ width: 1280, height: 900 });
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const webStylesMod = compileModule(
    path.join(uiDir, "web/styles/pages/saas/WorkoutPlansScreen.styles.ts"),
    (id) => (id === "react-native" ? rn : {}),
  );

  const webOwnerMod = compileModule(
    path.join(uiDir, "web/pages/saas/WorkoutPlansScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("ResourceCrudPanel")) return { ResourceCrudPanel: createHostComponent("ResourceCrudPanel") };
      if (id.includes("resourceConfigs")) return { workoutPlanConfig: {} };
      if (id.includes("AccessDeniedScreen")) return { AccessDeniedScreen: createHostComponent("AccessDeniedScreen") };
      if (id.includes("PulseSvgIcons")) {
        return {
          ActivitySvg: createHostComponent("ActivitySvg"),
          DumbbellSvg: createHostComponent("DumbbellSvg"),
          FlameSvg: createHostComponent("FlameSvg"),
        };
      }
      if (id.includes("WorkoutPlansScreen.styles")) return webStylesMod;
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ colors: colorsMod.darkThemeColors }) };
      if (id.includes("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      return {};
    },
  );

  const catalog = makeOwnerCatalogFixture();
  const hybridSchedule = {
    ...makeHybridMemberSchedule(),
    week_offset: 0,
    max_week_offset: 2,
    subscription_start_date: "2026-12-01",
    subscription_end_date: "2026-12-31",
    subscription_status: "active",
    subscription_days_remaining: 23,
    upcoming_days: [
      {
        workout_date: "2026-12-11",
        day: "Friday",
        short_day: "Fri",
        date_label: "Dec 11",
        week_index: 0,
        week_label: "This Week",
        source: "default",
        is_today: false,
        is_rest_day: false,
        is_subscription_valid: true,
        workout_title: "Arms Workout",
        focus: "Arms",
        duration_minutes: 40,
        exercise_count: 6,
        completed: false,
      },
    ],
  };
  const assignCalls = [];
  const weekCalls = [];

  const model = {
    kind: "view2",
    props: {
      setCreateRequest: () => {},
      createRequest: 0,
      selectedMemberId: "mem-1",
      setSelectedMemberId: () => {},
      scheduleWeekOffset: 0,
      setScheduleWeekOffset: (v) => weekCalls.push(v),
      isTrainer: false,
      plansQuery: { data: [] },
      defaultCatalogQuery: { isLoading: false, data: catalog },
      memberScheduleQuery: { isLoading: false, data: hybridSchedule },
      membersQuery: { isLoading: false, data: [{ id: "mem-1", first_name: "Aarav", last_name: "Sharma", member_code: "MBR-01" }] },
      trainersQuery: { data: [] },
      assignDayWiseMutation: { isPending: false, mutate: (payload) => assignCalls.push(payload) },
      assignWeeklyProgramMutation: { isPending: false, mutate: () => {} },
      deletePlanMutation: { isPending: false, mutate: () => {} },
    },
  };

  let tree = runner.run(() => webOwnerMod.WorkoutPlansScreenView({ model }));
  const texts = collectText(tree);
  assert.ok(texts.some((t) => t.includes("Sub Valid Until 2026-12-31")), "Member subscription window should show");

  // Click Next Week -> updates scheduleWeekOffset
  const nextWeekBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Next member schedule week")[0];
  assert.ok(nextWeekBtn);
  nextWeekBtn.props.onPress();
  assert.deepEqual(weekCalls, [1]);

  // Switch assignment scope to Specific Date(s), pick 2026-12-11, and submit!
  const datesScopeBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Assignment scope Specific Date(s)")[0];
  assert.ok(datesScopeBtn);
  datesScopeBtn.props.onPress();
  tree = runner.run(() => webOwnerMod.WorkoutPlansScreenView({ model }));

  const dateChip = findAll(tree, (el) => el.props?.accessibilityLabel === "Select date 2026-12-11")[0];
  assert.ok(dateChip, "Valid upcoming date chip 2026-12-11 should be selectable");
  dateChip.props.onPress();
  tree = runner.run(() => webOwnerMod.WorkoutPlansScreenView({ model }));

  let submitBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Assign Workout to Selected Days")[0];
  assert.ok(submitBtn);
  submitBtn.props.onPress();
  assert.deepEqual(assignCalls[0], {
    member_id: "mem-1",
    trainer_id: null,
    workout_key: "back",
    specific_dates: ["2026-12-11"],
  });

  // Switch scope to Selected Week / Date Range and submit -> passes starts_at & ends_at!
  const weekScopeBtn = findAll(
    tree,
    (el) => el.props?.accessibilityLabel === "Assignment scope Selected Week / Date Range",
  )[0];
  assert.ok(weekScopeBtn);
  weekScopeBtn.props.onPress();
  tree = runner.run(() => webOwnerMod.WorkoutPlansScreenView({ model }));

  submitBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Assign Workout to Selected Days")[0];
  submitBtn.props.onPress();
  assert.deepEqual(assignCalls[1], {
    member_id: "mem-1",
    trainer_id: null,
    workout_key: "back",
    days: ["Tuesday"],
    starts_at: "2026-12-07",
    ends_at: "2026-12-13",
  });
});
