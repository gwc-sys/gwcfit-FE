const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");
const React = require("react");

const ROOT = path.resolve(__dirname, "../../..");

const jsxRuntime = require("react/jsx-runtime");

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
    TextInput: createHost("TextInput"),
    Image: createHost("Image"),
    Pressable: createHost("Pressable"),
    ScrollView: createHost("ScrollView"),
    RefreshControl: createHost("RefreshControl"),
    ActivityIndicator: createHost("ActivityIndicator"),
    Modal: createHost("Modal"),
    Switch: createHost("Switch"),
    Keyboard: { dismiss: () => {} },
    Platform: { OS: "ios", select: (obj) => obj.ios ?? obj.default },
    StyleSheet: {
      create: (s) => s,
      flatten: (s) => (Array.isArray(s) ? Object.assign({}, ...s.filter(Boolean)) : s || {}),
      hairlineWidth: 1,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    },
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  };
}

function walkTree(node, fn) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((child) => walkTree(child, fn));
    return;
  }
  fn(node);
  if (node.props && node.props.children) {
    walkTree(node.props.children, fn);
  }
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
        if (states.length <= i) {
          states.push(typeof initial === "function" ? initial() : initial);
        }
        const setState = (next) => {
          states[i] = typeof next === "function" ? next(states[i]) : next;
        };
        return [states[i], setState];
      },
      useMemo(fn) {
        return fn();
      },
      useEffect() {},
      useRef(initial) {
        const i = idx++;
        if (states.length <= i) states.push({ current: initial });
        return states[i];
      },
    },
    reset() {
      idx = 0;
    },
  };
}

const mockGenderLibrary = {
  Male: [
    {
      key: "./bench_press.gif",
      slug: "bench_press",
      title: "Bench Press",
      image: { uri: "male_image/bench_press.gif" },
      gender: "Male",
      group: "Chest",
      assetPath: "male_image/bench_press.gif",
      equipment: "Barbell",
      focus: "Chest & shoulders",
    },
    {
      key: "./barbell_squats.gif",
      slug: "barbell_squats",
      title: "Barbell Squats",
      image: { uri: "male_image/barbell_squats.gif" },
      gender: "Male",
      group: "Legs & Glutes",
      assetPath: "male_image/barbell_squats.gif",
      equipment: "Barbell",
      focus: "Legs & glutes",
    },
    {
      key: "./treadmill_running.gif",
      slug: "treadmill_running",
      title: "Treadmill Running",
      image: { uri: "male_image/treadmill_running.gif" },
      gender: "Male",
      group: "Cardio",
      assetPath: "male_image/treadmill_running.gif",
      equipment: "Cardio machine",
      focus: "Cardio & conditioning",
    },
  ],
  Female: [
    {
      key: "./bench_press.gif",
      slug: "bench_press",
      title: "Bench Press",
      image: { uri: "female_image/bench_press.gif" },
      gender: "Female",
      group: "Chest",
      assetPath: "female_image/bench_press.gif",
      equipment: "Barbell",
      focus: "Chest & shoulders",
    },
    {
      key: "./barbell_squats.gif",
      slug: "barbell_squats",
      title: "Barbell Squats",
      image: { uri: "female_image/barbell_squats.gif" },
      gender: "Female",
      group: "Legs & Glutes",
      assetPath: "female_image/barbell_squats.gif",
      equipment: "Barbell",
      focus: "Legs & glutes",
    },
    {
      key: "./treadmill_running.gif",
      slug: "treadmill_running",
      title: "Treadmill Running",
      image: { uri: "female_image/treadmill_running.gif" },
      gender: "Female",
      group: "Cardio",
      assetPath: "female_image/treadmill_running.gif",
      equipment: "Cardio machine",
      focus: "Cardio & conditioning",
    },
  ],
};

test("1. genderWorkoutMedia selects strictly Male or Female GIFs based on member gender, with fuzzy & SVG fallback", () => {
  const mediaMod = transpileAndRun(
    path.join(ROOT, "utils/genderWorkoutMedia.ts"),
    (id) => {
      if (id.includes("genderExerciseLibrary")) {
        return { genderExerciseLibrary: mockGenderLibrary };
      }
      return require(id);
    },
  );

  // Female member overrides stale Male session tag -> Female image!
  const femaleSquat = mediaMod.resolveGenderExerciseMedia({
    memberGender: "Female",
    sessionGender: "Male",
    slug: "barbell_squats",
    name: "Barbell Squats",
    group: "Legs & Glutes",
    libraryOverride: mockGenderLibrary,
  });
  assert.equal(femaleSquat.gender, "Female");
  assert.equal(femaleSquat.assetPath, "female_image/barbell_squats.gif");
  assert.deepEqual(femaleSquat.image, { uri: "female_image/barbell_squats.gif" });

  // Male member gets Male image
  const maleBench = mediaMod.resolveGenderExerciseMedia({
    memberGender: "male",
    name: "Bench Press",
    group: "Chest",
    libraryOverride: mockGenderLibrary,
  });
  assert.equal(maleBench.gender, "Male");
  assert.equal(maleBench.assetPath, "male_image/bench_press.gif");

  // Unmatched custom cardio exercise falls back to Female Cardio representative GIF
  const femaleCardioFallback = mediaMod.resolveGenderExerciseMedia({
    memberGender: "Female",
    name: "Sprint Intervals",
    group: "Cardio",
    libraryOverride: mockGenderLibrary,
  });
  assert.equal(femaleCardioFallback.gender, "Female");
  assert.equal(femaleCardioFallback.assetPath, "female_image/treadmill_running.gif");

  // Empty library degrades cleanly to image: null so GenderWorkoutIllustration SVG renders
  const svgFallback = mediaMod.resolveGenderExerciseMedia({
    memberGender: "Female",
    name: "Bench Press",
    group: "Chest",
    libraryOverride: null,
  });
  assert.equal(svgFallback.gender, "Female");
  assert.equal(svgFallback.image, null);
  assert.equal(svgFallback.category, "Chest");
});

test("2. GenderWorkoutIllustration renders distinct Male and Female athletic workout SVGs", () => {
  const rn = makeReactNativeMock();
  const mediaMod = transpileAndRun(
    path.join(ROOT, "utils/genderWorkoutMedia.ts"),
    () => ({}),
  );
  const svgMod = transpileAndRun(
    path.join(ROOT, "components/GenderWorkoutIllustration.tsx"),
    (id) => {
      if (id === "react") return React;
      if (id === "react-native") return rn;
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHost("Svg"),
          Circle: createHost("Circle"),
          Line: createHost("Line"),
          Path: createHost("Path"),
          Rect: createHost("Rect"),
        };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("genderWorkoutMedia")) return mediaMod;
      return require(id);
    },
  );

  const maleTree = svgMod.GenderWorkoutIllustration({ gender: "Male", category: "Chest", size: 48, dark: false });
  const femaleTree = svgMod.GenderWorkoutIllustration({ gender: "Female", category: "Legs & Glutes", size: 48, dark: true });

  assert.equal(maleTree.props.testID, "gender-workout-svg-male");
  assert.match(maleTree.props.accessibilityLabel, /Male Chest workout illustration/i);
  assert.equal(femaleTree.props.testID, "gender-workout-svg-female");
  assert.match(femaleTree.props.accessibilityLabel, /Female Legs & Glutes workout illustration/i);

  const malePaths = [];
  walkTree(maleTree, (n) => {
    const typeName = typeof n?.type === "string" ? n.type : n?.type?.displayName;
    if (typeName === "Path" && n?.props?.d) malePaths.push(n.props.d);
  });
  const femalePaths = [];
  walkTree(femaleTree, (n) => {
    const typeName = typeof n?.type === "string" ? n.type : n?.type?.displayName;
    if (typeName === "Path" && n?.props?.d) femalePaths.push(n.props.d);
  });
  assert.ok(malePaths.length > 0 && femalePaths.length > 0, "Both SVGs should render vector paths");
  assert.notDeepEqual(malePaths, femalePaths, "Male and Female SVGs should have distinct silhouettes/poses");
});

function loadMobileThemeMod(rn) {
  const glassTheme = transpileAndRun(path.join(ROOT, "ui/mobile/theme/theme.ts"), (sub) => {
    if (sub === "react-native") return rn;
    if (sub.includes("theme/theme") || sub.includes("../../../theme")) {
      return {
        radius: { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 },
        spacing: { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 },
        typography: { h1: {}, h2: {}, h3: {}, body: {}, caption: {} },
        lightThemeColors: {},
        darkThemeColors: {},
      };
    }
    return {};
  });
  return glassTheme;
}

test("3. Mobile MemberProfileScreen renders Male/Female selector and triggers selectGender", async () => {
  const rn = makeReactNativeMock();
  const runner = createHookRunner();
  const themeMod = loadMobileThemeMod(rn);

  const profileMod = transpileAndRun(
    path.join(ROOT, "ui/mobile/screens/member/MemberProfileScreen.tsx"),
    (id) => {
      if (id === "react") return runner.react;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return {
          SafeAreaView: createHost("SafeAreaView"),
          useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
        };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: false, colors: {} }) };
      if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: rn.View };
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHost("NoticeBanner") };
      if (id.includes("PrimaryButton")) return { PrimaryButton: createHost("PrimaryButton") };
      if (id.includes("theme/theme")) return themeMod;
      if (id.includes("formatters")) return { formatDate: (d) => String(d || ""), initials: () => "AR" };
      if (id.includes("logoutConfirmation")) return { requestLogoutConfirmation: () => {} };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      return {};
    },
  );

  let selected = null;
  const tree = profileMod.MemberProfileScreenView({
    model: {
      kind: "view1",
      props: {
        profile: { member_name: "Asha Rao", email: "asha@gym.com", gender: "Male", gym_name: "PulseFit" },
        form: { phone: "", gender: "Male", weight: "60", height: "165", fitnessGoal: "Strength" },
        setForm: () => {},
        selectGender: async (g) => {
          selected = g;
          return true;
        },
        updateProfile: { isPending: false, error: null },
        submit: async () => true,
        navigation: { navigate: () => {} },
      },
    },
  });

  let femaleBtn = null;
  walkTree(tree, (n) => {
    if (n?.props?.accessibilityLabel === "Select Female workout visuals") {
      femaleBtn = n;
    }
  });
  assert.ok(femaleBtn, "Member profile should display Female gender option button");
  await femaleBtn.props.onPress();
  assert.equal(selected, "Female");
});

test("4. Mobile MemberWorkoutScreen renders Male vs Female workout GIFs & guide badge from member gender", () => {
  const rn = makeReactNativeMock();
  const runner = createHookRunner();
  const themeMod = loadMobileThemeMod(rn);
  const mediaMod = transpileAndRun(
    path.join(ROOT, "utils/genderWorkoutMedia.ts"),
    (id) => {
      if (id.includes("genderExerciseLibrary")) {
        return { genderExerciseLibrary: mockGenderLibrary };
      }
      return require(id);
    },
  );
  const assignedMod = transpileAndRun(path.join(ROOT, "utils/assignedWorkoutPlans.ts"), (id) => require(id));
  const metricsMod = transpileAndRun(path.join(ROOT, "utils/workoutGoalMetrics.ts"), (id) =>
    id.includes("assignedWorkoutPlans") ? assignedMod : require(id),
  );
  const calendarMod = transpileAndRun(path.join(ROOT, "utils/calendarWorkoutSchedule.ts"), (id) => require(id));
  const svgMod = transpileAndRun(
    path.join(ROOT, "components/GenderWorkoutIllustration.tsx"),
    (id) => {
      if (id === "react") return React;
      if (id === "react-native") return rn;
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHost("Svg"),
          Circle: createHost("Circle"),
          Line: createHost("Line"),
          Path: createHost("Path"),
          Rect: createHost("Rect"),
        };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("genderWorkoutMedia")) return mediaMod;
      return require(id);
    },
  );

  const screenMod = transpileAndRun(
    path.join(ROOT, "ui/mobile/screens/member/MemberWorkoutScreen.tsx"),
    (id) => {
      if (id === "react") return runner.react;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return {
          SafeAreaView: createHost("SafeAreaView"),
          useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
        };
      }
      if (id === "react-native-svg") return { default: createHost("Svg"), Circle: createHost("Circle") };
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: false, colors: {} }) };
      if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: rn.View };
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("GenderWorkoutIllustration")) return svgMod;
      if (id.includes("genderWorkoutMedia")) return mediaMod;
      if (id.includes("theme/theme")) return themeMod;
      if (id.includes("workoutGoalMetrics")) return metricsMod;
      if (id.includes("assignedWorkoutPlans")) return assignedMod;
      if (id.includes("calendarWorkoutSchedule")) return calendarMod;
      return {};
    },
  );

  const sampleWorkout = {
    workout_plan_uuid: "plan-1",
    workout_plan_name: "Chest Workout",
    goal: "Chest Strength",
    level: "Intermediate",
    completion_status: "not_started",
    completed_workouts: 0,
    weekly_consistency: 0,
    is_assigned_today: true,
    is_default_plan: true,
    workout_source: "default",
    category: "Chest",
    scheduled_days: ["Monday"],
    sessions: [
      {
        day: "Monday",
        title: "Chest Workout",
        exercises: [
          { name: "Bench Press", slug: "bench_press", sets: 4, reps: "10", rest: "90s", equipment: "Barbell", group: "Chest" },
        ],
      },
    ],
  };

  runner.reset();
  const femaleTree = screenMod.MemberWorkoutScreenView({
    model: {
      kind: "view1",
      props: {
        profile: { member_name: "Asha Rao", gender: "Female" },
        memberGender: "Female",
        workouts: [sampleWorkout],
        query: { data: [sampleWorkout], isLoading: false, isRefetching: false, refetch: () => {} },
        classesQuery: { data: [], isLoading: false },
        classes: [],
        navigation: { navigate: () => {} },
      },
    },
  });

  const texts = collectText(femaleTree);
  assert.ok(texts.includes("Chest Workout"), "Workout card should cleanly display the workout name");
  assert.ok(!texts.includes("Female Guide"), "Workout card header must stay clean without redundant Female Guide badge clutter");

  const thumbImages = [];
  const thumbLabels = [];
  walkTree(femaleTree, (n) => {
    const typeName = typeof n?.type === "string" ? n?.type : n?.type?.displayName;
    if (typeName === "Image" && n?.props?.source?.uri) {
      thumbImages.push(n.props.source.uri);
      if (n?.props?.accessibilityLabel) {
        thumbLabels.push(n.props.accessibilityLabel);
      }
    }
  });
  assert.ok(
    thumbImages.includes("female_image/bench_press.gif"),
    `Expected female_image/bench_press.gif in rendered thumbnails, got: ${JSON.stringify(thumbImages)}`,
  );
  assert.ok(
    thumbLabels.includes("Female Bench Press demonstration"),
    `Expected Female exercise demonstration accessibility label, got: ${JSON.stringify(thumbLabels)}`,
  );
});

test("5. Staff MemberFormScreen (Mobile & Web) displays Male/Female gender option in Member section", () => {
  const rn = makeReactNativeMock();
  const capturedFields = [];
  const fakeController = ({ name, render }) => {
    capturedFields.push(name);
    return render({ field: { value: "Female", onChange: () => {}, onBlur: () => {} } });
  };
  const mockTheme = {
    getMobileSemanticPalette: () => ({
      textPrimary: "#1C1C1E",
      textSecondary: "rgba(28, 28, 30, 0.62)",
      border: "rgba(28, 28, 30, 0.16)",
      surfaceInset: "#F2F2F7",
    }),
  };

  for (const relPath of [
    "ui/mobile/screens/saas/MemberFormScreen.tsx",
    "ui/web/pages/saas/MemberFormScreen.tsx",
  ]) {
    capturedFields.length = 0;
    const mod = transpileAndRun(path.join(ROOT, relPath), (id) => {
      if (id === "react") return React;
      if (id === "react-native") return rn;
      if (id === "react-hook-form") return { Controller: fakeController };
      if (id === "@expo/vector-icons") return { Ionicons: createHost("Ionicons") };
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("AppThemeProvider")) return { useAppTheme: () => ({ isDark: false }) };
      if (id.includes("theme/theme") || id.includes("glassTokens")) return mockTheme;
      if (id.includes("DataState")) return { DataState: createHost("DataState") };
      if (id.includes("DatePickerField")) return { DatePickerField: createHost("DatePickerField") };
      if (id.includes("FormTextField")) return { FormTextField: createHost("FormTextField") };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHost("NoticeBanner") };
      if (id.includes("PrimaryButton")) return { PrimaryButton: createHost("PrimaryButton") };
      if (id.includes("RelationshipSelectField")) return { RelationshipSelectField: createHost("RelationshipSelectField") };
      if (id.includes("ScreenHeader")) return { ScreenHeader: createHost("ScreenHeader") };
      if (id.includes("Screen")) return { Screen: createHost("Screen") };
      if (id.includes("AccessDeniedScreen")) return { AccessDeniedScreen: createHost("AccessDeniedScreen") };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      return {};
    });

    const tree = mod.MemberFormScreenView({
      model: {
        kind: "view2",
        props: {
          styles: { screen: {}, form: {}, groupTitle: {} },
          navigation: { goBack: () => {} },
          memberQuery: { data: { first_name: "Asha", last_name: "Rao", member_code: "M-01" }, isLoading: false },
          Field: createHost("Field"),
          control: {},
          errors: {},
          plansQuery: { isLoading: false, isFetching: false },
          planOptions: [],
          trainersQuery: { isLoading: false, isFetching: false },
          trainerOptions: [],
          handlePlanChange: () => {},
          handleStartDateChange: () => {},
          handleEndDateChange: () => {},
          updateMember: { isPending: false, error: null },
          submit: () => {},
        },
      },
    });

    const labels = [];
    const visitExpand = (node) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach(visitExpand);
        return;
      }
      if (node.type === fakeController) {
        visitExpand(fakeController(node.props));
        return;
      }
      if (node.props?.accessibilityLabel) labels.push(node.props.accessibilityLabel);
      if (node.props?.children) visitExpand(node.props.children);
    };
    visitExpand(tree);
    assert.ok(capturedFields.includes("gender"), `${relPath} must bind a 'gender' form controller`);
    assert.ok(labels.includes("Set member gender to Male"), `${relPath} missing Male button`);
    assert.ok(labels.includes("Set member gender to Female"), `${relPath} missing Female button`);
  }
});
