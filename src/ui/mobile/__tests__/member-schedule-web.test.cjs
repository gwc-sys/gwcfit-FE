const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");
const vm = require("node:vm");

const mobileDir = path.resolve(__dirname, "..");
const uiDir = path.resolve(mobileDir, "..");
const srcDir = path.resolve(uiDir, "..");

function createHostComponent(name) {
  const Component = (props) => ({ type: name, props });
  Component.displayName = name;
  return Component;
}

const jsxRuntime = {
  Fragment: Symbol.for("react.fragment"),
  jsx(type, props) {
    return { type, props };
  },
  jsxs(type, props) {
    return { type, props };
  },
};

function createHookRunner() {
  const states = [];
  let idx = 0;
  const runtime = {
    useState(initial) {
      const i = idx++;
      if (!(i in states)) states[i] = typeof initial === "function" ? initial() : initial;
      return [
        states[i],
        (next) => {
          states[i] = typeof next === "function" ? next(states[i]) : next;
        },
      ];
    },
    useMemo(fn) {
      return fn();
    },
    useCallback(fn) {
      return fn;
    },
    useEffect() {},
  };
  return {
    runtime,
    run(fn) {
      idx = 0;
      return fn();
    },
  };
}

function renderTree(node) {
  if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return node;
  }
  if (Array.isArray(node)) return node.map(renderTree);
  if (typeof node.type === "function") return renderTree(node.type(node.props ?? {}));
  if (node.props && "children" in node.props) {
    return { ...node, props: { ...node.props, children: renderTree(node.props.children) } };
  }
  return node;
}

function collectText(node, out = []) {
  if (node == null || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, out);
    return out;
  }
  if (node.props && "children" in node.props) collectText(node.props.children, out);
  return out;
}

function findNodes(node, predicate, out = []) {
  if (node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  if (node.props && "children" in node.props) findNodes(node.props.children, predicate, out);
  return out;
}

function compileTs(filePath, resolver) {
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: filePath,
  });
  const mod = { exports: {} };
  vm.runInNewContext(
    outputText,
    { module: mod, exports: mod.exports, require: resolver, console },
    { filename: filePath },
  );
  return mod.exports;
}

const colorsMod = compileTs(path.join(srcDir, "theme/colors.ts"), () => ({}));

function toIso(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

test("Web MemberScheduleScreenView shows real upcoming workouts with date & time, removes hardcoded mock data, and supports per-session reschedule/skip", () => {
  const schedulePath = path.join(uiDir, "web/pages/member/MemberScheduleScreenView.tsx");
  const source = fs.readFileSync(schedulePath, "utf8");

  // Dual-UI isolation guard
  assert.ok(!/\buseMemberClasses\s*\(/.test(source), "Must not call useMemberClasses directly in ui/web");
  assert.ok(!/\buseMemberWorkouts\s*\(/.test(source), "Must not call useMemberWorkouts directly in ui/web");
  assert.ok(!source.includes("November 5, 2026"), "Must not hardcode November 5, 2026");
  assert.ok(!source.includes("Upper Body & Core Warmup"), "Must not hardcode fake completed workout");

  const runner = createHookRunner();
  const navCalls = [];
  const rn = {
    Modal: createHostComponent("Modal"),
    Pressable: createHostComponent("Pressable"),
    RefreshControl: createHostComponent("RefreshControl"),
    StyleSheet: { create: (s) => s },
    Text: createHostComponent("Text"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width: 1280, height: 900 }),
  };

  const mod = compileTs(schedulePath, (id) => {
    if (id === "react") return { ...runner.runtime, default: runner.runtime };
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id === "@react-navigation/native") {
      return { useNavigation: () => ({ navigate: (r, p) => navCalls.push({ r, p }), goBack: () => {} }) };
    }
    if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
    if (id.includes("AppThemeProvider")) {
      return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false }) };
    }
    if (id.includes("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { full_name: "Mahesh" } }) };
    return {};
  });

  const now = new Date();
  const todayIso = toIso(now);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowIso = toIso(tomorrow);
  const dayAfter = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 2);
  const dayAfterIso = toIso(dayAfter);

  const model = {
    kind: "view1",
    props: {
      navigation: { navigate: (r, p) => navCalls.push({ r, p }), goBack: () => {} },
      user: { full_name: "Mahesh" },
      query: { data: [], isRefetching: false, refetch: () => {} },
      workoutsQuery: {
        isRefetching: false,
        refetch: () => {},
        data: [
          {
            workout_plan_uuid: "w-today",
            workout_plan_name: "Full Body Foundation Workout",
            is_default_plan: true,
            workout_source: "default",
            today_duration_minutes: 35,
            today_calories_kcal: 245,
            goal: "Balanced Strength",
            completion_status: "pending",
          },
          {
            workout_plan_uuid: "w-custom",
            workout_plan_name: "Coach Push Strength",
            is_default_plan: false,
            workout_source: "trainer",
            trainer_name: "Trainer Rohit",
            today_duration_minutes: 45,
            today_calories_kcal: 330,
            goal: "Upper Body Push",
            completion_status: "pending",
          },
        ],
      },
      workoutScheduleQuery: { isRefetching: false, refetch: () => {} },
      workoutSchedule: {
        source: "hybrid",
        has_trainer_workouts: true,
        active_program_name: "Full Body 3x",
        weekly_schedule: [],
        upcoming_days: [
          {
            workout_date: todayIso,
            day: "Monday",
            short_day: "Mon",
            date_label: "Dec 14",
            week_index: 0,
            week_label: "This Week",
            source: "default",
            is_today: true,
            is_rest_day: false,
            is_subscription_valid: true,
            workout_plan_uuid: "w-today",
            workout_title: "Full Body Foundation Workout",
            focus: "Full Body Mobility & Strength",
            duration_minutes: 35,
            exercise_count: 6,
            completed: false,
          },
          {
            workout_date: tomorrowIso,
            day: "Tuesday",
            short_day: "Tue",
            date_label: "Dec 15",
            week_index: 0,
            week_label: "This Week",
            source: "rest",
            is_today: false,
            is_rest_day: true,
            is_subscription_valid: true,
            workout_title: "Active Recovery Rest Day",
            focus: "Rest",
            duration_minutes: 0,
            exercise_count: 0,
            completed: false,
          },
          {
            workout_date: dayAfterIso,
            day: "Wednesday",
            short_day: "Wed",
            date_label: "Dec 16",
            week_index: 0,
            week_label: "This Week",
            source: "trainer",
            is_today: false,
            is_rest_day: false,
            is_subscription_valid: true,
            workout_plan_uuid: "w-custom",
            workout_title: "Coach Push Strength",
            focus: "Chest, Shoulders & Triceps",
            trainer_name: "Trainer Rohit",
            duration_minutes: 45,
            exercise_count: 7,
            completed: false,
          },
        ],
      },
    },
  };

  let tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));
  let texts = collectText(tree);

  // 1. Shows 2 real upcoming workouts (rest day excluded!) with exact dates & times
  assert.ok(texts.includes("2 sessions scheduled"), `Expected '2 sessions scheduled', got: ${texts.filter((t) => t.includes("scheduled"))}`);
  assert.ok(texts.includes("Full Body Foundation Workout"));
  assert.ok(texts.includes("Coach Push Strength"));
  assert.ok(!texts.includes("Active Recovery Rest Day"), "Rest day must not appear as an upcoming workout");
  assert.ok(texts.includes("TODAY"));
  assert.ok(texts.includes("PulseFit Default"));
  assert.ok(texts.includes("Trainer Assigned"));
  assert.ok(texts.some((t) => t.includes("10:00 AM") && t.includes(String(now.getFullYear()))), "Upcoming card must display both date and time");
  assert.ok(texts.includes("0 completed"), "Completed workouts count must be real (0)");
  assert.ok(!texts.includes("Upper Body & Core Warmup"), "Fake completed workout must never render");

  // 2. Start Session MUST exist ONLY for Today's workout — NEVER for future days' workouts
  const startTodayBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Start Session Full Body Foundation Workout",
  )[0];
  assert.ok(startTodayBtn, "Start Session button must be available for today's workout");
  startTodayBtn.props.onPress();
  const lastNav = navCalls.at(-1);
  assert.equal(lastNav?.r, "MemberWorkoutSession");
  assert.equal(lastNav?.p?.workoutPlanUuid, "w-today");

  const startFutureBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Start Session Coach Push Strength",
  )[0];
  assert.equal(startFutureBtn, undefined, "Future day workout must NOT show Start Session button today");
  assert.ok(
    texts.some((t) => t.startsWith("Starts ")),
    "Future day workout should display scheduled start date badge instead of Start Session",
  );

  // 3. Per-session Reschedule updates ONLY the selected workout's time
  const rescheduleBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Reschedule Full Body Foundation Workout")[0];
  assert.ok(rescheduleBtn, "Reschedule button for Full Body Foundation Workout must exist");
  rescheduleBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));

  const timeBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Select time 06:00 PM")[0];
  assert.ok(timeBtn, "Time picker 06:00 PM must exist in Reschedule modal");
  timeBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));

  const confirmBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Confirm Reschedule")[0];
  confirmBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));
  texts = collectText(tree);
  assert.ok(texts.some((t) => t.includes("06:00 PM")), "Rescheduled workout should show new 06:00 PM time");
  assert.ok(texts.some((t) => t.includes("10:00 AM")), "Other workout must keep its own 10:00 AM time");

  // 4. Per-session Skip hides ONLY that workout
  const skipBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Skip Full Body Foundation Workout")[0];
  skipBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));
  texts = collectText(tree);
  assert.ok(texts.includes("1 session scheduled"));
  assert.ok(!texts.includes("Full Body Foundation Workout"));
  assert.ok(texts.includes("Coach Push Strength"));

  // 5. Rescheduling a future workout to Today unlocks Start Session for it
  const rescheduleFutureBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Reschedule Coach Push Strength")[0];
  rescheduleFutureBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));
  const todayChoiceLabel = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const pickTodayBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === `Select date ${todayChoiceLabel}`)[0];
  assert.ok(pickTodayBtn, "Reschedule modal must allow selecting Today");
  pickTodayBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));
  const confirmFutureBtn = findNodes(tree, (n) => n.props?.accessibilityLabel === "Confirm Reschedule")[0];
  confirmFutureBtn.props.onPress();
  tree = renderTree(runner.run(() => mod.MemberScheduleScreenView({ model })));

  const unlockedStartBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Start Session Coach Push Strength",
  )[0];
  assert.ok(unlockedStartBtn, "Rescheduling future workout to Today must unlock Start Session");
  unlockedStartBtn.props.onPress();
  assert.equal(navCalls.at(-1)?.p?.workoutPlanUuid, "w-custom");
});
