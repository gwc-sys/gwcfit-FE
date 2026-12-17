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

function walkElements(node, visit) {
  if (node == null || typeof node === "boolean") return;
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  if (typeof node === "object" && "type" in node) {
    visit(node);
    if (node.props && "children" in node.props) {
      walkElements(node.props.children, visit);
    }
  }
}

function getElementName(el) {
  if (!el || !el.type) return "";
  if (typeof el.type === "string") return el.type;
  return el.type.displayName || el.type.name || "";
}

function findAll(tree, predicate) {
  const out = [];
  walkElements(tree, (el) => {
    if (predicate(el)) out.push(el);
  });
  return out;
}

function findByName(tree, name) {
  return findAll(tree, (el) => getElementName(el) === name);
}

function textContent(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textContent).join("");
  if (typeof node === "object" && node.props) return textContent(node.props.children);
  return "";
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
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) {
        hooks[idx] = { current: initial };
      }
      return hooks[idx];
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

function createNativeMock() {
  const Pressable = (props) => {
    const resolvedStyle =
      typeof props?.style === "function" ? props.style({ pressed: false }) : props?.style;
    return React.createElement("Pressable", { ...props, style: resolvedStyle }, props?.children);
  };
  Pressable.displayName = "Pressable";

  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Alert: { alert: () => {} },
    FlatList: createHostComponent("FlatList"),
    Image: createHostComponent("Image"),
    ImageBackground: createHostComponent("ImageBackground"),
    KeyboardAvoidingView: createHostComponent("KeyboardAvoidingView"),
    Linking: { openURL: async () => {}, openSettings: async () => {} },
    Modal: createHostComponent("Modal"),
    Platform: { OS: "ios", Version: "26.0", select: (o) => o.ios ?? o.default },
    Pressable,
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    Share: { share: async () => {} },
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      absoluteFillObject: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      flatten: flattenStyle,
    },
    Switch: createHostComponent("Switch"),
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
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

function createLoader({ isDark = false } = {}) {
  const runner = createHookRunner();
  const rn = createNativeMock();
  const cache = new Map();

  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;

  function loadFile(absPath) {
    if (cache.has(absPath)) return cache.get(absPath);
    const modExports = compileModule(absPath, (id) => {
      if (id === "react") return runner.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return {
          SafeAreaView: createHostComponent("SafeAreaView"),
          useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
        };
      }
      if (id === "@expo/vector-icons") {
        return { Ionicons: createHostComponent("Ionicons") };
      }
      if (id === "expo-linear-gradient") {
        return { LinearGradient: createHostComponent("LinearGradient") };
      }
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHostComponent("Svg"),
          Svg: createHostComponent("Svg"),
          Circle: createHostComponent("Circle"),
          Defs: createHostComponent("Defs"),
          G: createHostComponent("G"),
          Line: createHostComponent("Line"),
          LinearGradient: createHostComponent("SvgLinearGradient"),
          Path: createHostComponent("Path"),
          Polygon: createHostComponent("Polygon"),
          Polyline: createHostComponent("Polyline"),
          Rect: createHostComponent("Rect"),
          Stop: createHostComponent("Stop"),
          Text: createHostComponent("SvgText"),
        };
      }
      if (id === "react-native-reanimated") {
        return { useReducedMotion: () => false };
      }
      if (id === "@react-navigation/native") {
        return {
          useNavigation: () => ({ navigate: () => {}, goBack: () => {}, canGoBack: () => false }),
          useRoute: () => ({ params: {} }),
        };
      }
      if (id.includes("useAuthStore")) {
        return {
          useAuthStore: (selector) => {
            const state = { user: { id: "u1", full_name: "Test Member", email: "member@pulsefit.app", gym_name: "PulseFit" } };
            return typeof selector === "function" ? selector(state) : state;
          },
        };
      }
      if (id.includes("services/queryClient")) {
        return { queryClient: { invalidateQueries: () => {} } };
      }
      if (id.includes("AppThemeProvider")) {
        return {
          useAppTheme: () => ({
            isDark,
            mode: isDark ? "dark" : "light",
            colors: activeColors,
          }),
        };
      }
      if (id.includes("theme/colors")) return colorsMod;
      if (id.endsWith("theme/theme") || id.endsWith("theme/theme.ts")) {
        return loadFile(path.join(mobileDir, "theme/theme.ts"));
      }
      if (id.includes("adaptPageStyles")) {
        return { adaptPageStyles: (s) => s };
      }
      if (id.includes("NativePressable")) {
        return { Pressable: rn.Pressable };
      }
      if (id.includes("components/Screen")) {
        return { Screen: createHostComponent("Screen") };
      }
      if (id.includes("components/Header")) {
        return { Header: createHostComponent("Header") };
      }
      if (id.includes("components/PrimaryButton")) {
        return { PrimaryButton: createHostComponent("PrimaryButton") };
      }
      if (id.includes("components/NoticeBanner")) {
        return { NoticeBanner: createHostComponent("NoticeBanner") };
      }
      if (id.includes("components/DataState")) {
        return { DataState: createHostComponent("DataState") };
      }
      if (id.includes("components/MetricCard")) {
        return { MetricCard: createHostComponent("MetricCard") };
      }
      if (id.includes("components/ScreenHeader")) {
        return { ScreenHeader: createHostComponent("ScreenHeader") };
      }
      if (id.includes("components/StatusBadge")) {
        return { StatusBadge: createHostComponent("StatusBadge") };
      }
      if (id.includes("components/SurfacePanel")) {
        return { SurfacePanel: createHostComponent("SurfacePanel") };
      }
      if (id.includes("components/icons")) {
        return new Proxy({}, { get: (_, k) => createHostComponent(String(k)) });
      }
      if (id.includes("AccessDeniedScreen")) {
        return { AccessDeniedScreen: createHostComponent("AccessDeniedScreen") };
      }
      if (id.includes("MembershipCheckout")) {
        return { OwnerMembershipPayments: createHostComponent("OwnerMembershipPayments") };
      }
      if (id.includes("ResourceCrudPanel")) {
        return { ResourceCrudPanel: createHostComponent("ResourceCrudPanel") };
      }
      if (id.includes("resourceConfigs")) {
        return { dietPlanConfig: {} };
      }
      if (id.includes("DietFoodLibrary")) {
        return { DietFoodLibrary: createHostComponent("DietFoodLibrary") };
      }
      if (id.includes("appAlert")) {
        return { showAlert: () => {} };
      }
      if (id.includes("services/api/client")) {
        return { getApiErrorMessage: (e) => String(e ?? "") };
      }
      if (id.includes("membershipCheckout")) {
        return { membershipCheckoutApi: {} };
      }
      if (id.includes("services/api/operations")) {
        return { membershipPlansApi: { create: async () => {}, update: async () => {}, remove: async () => {} } };
      }
      if (id.includes("utils/formatters")) {
        return {
          formatCurrency: (cents) => `₹${Math.round((cents || 0) / 100)}`,
          formatDate: (d) => String(d || ""),
        };
      }
      if (id.includes("useResponsiveLayout")) {
        return { useResponsiveLayout: () => ({ width: 390, isSmallPhone: false }) };
      }
      if (id.includes("assets/images/")) {
        return 1;
      }
      if (id.includes("useActivitySync")) {
        return { useActivitySync: () => ({ status: "saved", error: null, retry: async () => {} }) };
      }
      if (id.includes("useMember")) {
        return {
          useMemberActivity: () => ({
            data: {
              today: { steps: 3200, hourly_steps: new Array(24).fill(100), source: "sensor", calories: 320, calorie_goal: 600 },
              history: [],
            },
            refetch: async () => {},
          }),
          useSyncMemberActivity: () => ({ isPending: false, mutate: () => {} }),
        };
      }
      if (id.includes("MemberActivityHistory")) {
        return { MemberActivityHistory: createHostComponent("MemberActivityHistory") };
      }
      if (id.includes("useDailySteps")) {
        return {
          useDailySteps: () => ({
            steps: 3200,
            hours: new Array(24).fill(100),
            date: "2026-12-09",
            status: "tracking",
            enable: async () => {},
          }),
        };
      }
      if (id.includes("MemberMobileHeader")) {
        return { MemberMobileHeader: createHostComponent("MemberMobileHeader") };
      }
      if (id.includes("MemberNavigation")) {
        return { MemberEmptyState: createHostComponent("MemberEmptyState") };
      }
      if (id.includes("MemberFeatureHeader")) {
        return { MemberFeatureHeader: createHostComponent("MemberFeatureHeader") };
      }
      if (id.includes("MemberPaymentReceipt")) {
        return { MemberPaymentReceiptModal: createHostComponent("MemberPaymentReceiptModal") };
      }
      if (id.includes("MemberMembershipScreen")) {
        return { MemberMembershipScreenView: createHostComponent("MemberMembershipScreenView") };
      }
      if (id.includes("MemberAttendanceScreen")) {
        return { MemberAttendanceScreenView: createHostComponent("MemberAttendanceScreenView") };
      }
      if (id.includes("MemberWorkoutScreen")) {
        return { MemberWorkoutScreenView: createHostComponent("MemberWorkoutScreenView") };
      }
      if (id.includes("MemberMealPlanScreen")) {
        return { MemberMealPlanScreenView: createHostComponent("MemberMealPlanScreenView") };
      }
      if (id.includes("MemberSettingsView")) {
        return { MemberSettingsView: createHostComponent("MemberSettingsView") };
      }
      if (id.includes("MemberMobileActivity")) {
        return { MemberMobileActivity: createHostComponent("MemberMobileActivity") };
      }
      if (id.includes("AdaptiveGlassSurface")) {
        return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      }
      if (id.includes("LiveActivity")) {
        return { startWorkoutLiveActivity: async () => {}, stopWorkoutLiveActivity: async () => {} };
      }
      if (id.includes("pose/CameraPoseStage")) {
        return { CameraPoseStage: createHostComponent("CameraPoseStage") };
      }
      // Relative TS file lookup
      if (id.startsWith(".")) {
        const base = path.resolve(path.dirname(absPath), id);
        for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")]) {
          if (fs.existsSync(candidate)) {
            return loadFile(candidate);
          }
        }
      }
      return {};
    });
    cache.set(absPath, modExports);
    return modExports;
  }

  return { loadFile, runner, activeColors, lightColors: colorsMod.lightThemeColors, darkColors: colorsMod.darkThemeColors };
}

function walkMobileSourceFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") walkMobileSourceFiles(full, out);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

// ============================================================================
// 1. Auth & Shared Workout / Exercise Screens
// ============================================================================

test("LoginScreen.styles adapts background, card surface, borders, and copy between Light and Dark themes", () => {
  const { loadFile, lightColors, darkColors } = createLoader({ isDark: false });
  const mod = loadFile(path.join(mobileDir, "styles/screens/auth/LoginScreen.styles.ts"));

  const light = mod.createStyles(lightColors);
  const dark = mod.createStyles(darkColors);

  assert.equal(light.page.backgroundColor, "#F2F2F7");
  assert.equal(light.hero.backgroundColor, "#F2F2F7");
  assert.equal(light.heroStat.backgroundColor, "#FFFFFF");
  assert.equal(light.heroTitle.color, "#000000");

  assert.equal(dark.page.backgroundColor, "#000000");
  assert.equal(dark.hero.backgroundColor, "#000000");
  assert.equal(dark.heroStat.backgroundColor, "#1C1C1E");
  assert.equal(dark.heroTitle.color, "#FFFFFF");
});

test("AIWorkoutGenerator, ExerciseDetail, and WorkoutPlan styles dynamically respond to Light and Dark themes", () => {
  const { loadFile, lightColors, darkColors } = createLoader({ isDark: false });

  const aiMod = loadFile(path.join(mobileDir, "styles/screens/AIWorkoutGeneratorScreen.styles.ts"));
  assert.equal(aiMod.createStyles(lightColors).heroCard.backgroundColor, "#FFFFFF");
  assert.equal(aiMod.createStyles(darkColors).heroCard.backgroundColor, "#1C1C1E");
  assert.equal(aiMod.createStyles(lightColors).heroTitle.color, "#000000");
  assert.equal(aiMod.createStyles(darkColors).heroTitle.color, "#FFFFFF");

  const exMod = loadFile(path.join(mobileDir, "styles/screens/ExerciseDetailScreen.styles.ts"));
  assert.equal(exMod.createStyles(lightColors).root.backgroundColor, "#F2F2F7");
  assert.equal(exMod.createStyles(darkColors).root.backgroundColor, "#000000");
  assert.equal(exMod.createStyles(lightColors).timerCard.backgroundColor, "#FFFFFF");
  assert.equal(exMod.createStyles(darkColors).timerCard.backgroundColor, "#1C1C1E");

  const wpMod = loadFile(path.join(mobileDir, "styles/screens/WorkoutPlanScreen.styles.ts"));
  assert.equal(wpMod.createStyles(lightColors).weekChip.backgroundColor, "#FFFFFF");
  assert.equal(wpMod.createStyles(darkColors).weekChip.backgroundColor, "#1C1C1E");
  assert.equal(wpMod.createStyles(lightColors).weekTextActive.color, "#FFFFFF");
  assert.equal(wpMod.createStyles(darkColors).weekTextActive.color, "#FFFFFF");
});

// ============================================================================
// 2. Member Feature Screens (Progress, Trainer, Notifications, Goals, Rewards)
// ============================================================================

test("MemberProgressScreenView renders Light and Dark canvases, cards, and inputs with readable contrast", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const mod = loader.loadFile(path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"));
    const tree = loader.runner.run(() =>
      mod.MemberProgressScreenView({
        model: {
          kind: "view1",
          props: {
            queryRefresh: () => undefined,
            query: { isLoading: false, isRefetching: false, isError: false, data: [], refetch: () => {} },
            profileQuery: { data: { height_cm: 175 } },
            goalsQuery: { data: [] },
            createLog: { isPending: false, mutate: () => {} },
            updateGoal: { isPending: false, mutate: () => {} },
            weight: "",
            setWeight: () => {},
            bodyFat: "",
            setBodyFat: () => {},
            muscleMass: "",
            setMuscleMass: () => {},
            chest: "",
            setChest: () => {},
            waist: "",
            setWaist: () => {},
            goalPct: "",
            setGoalPct: () => {},
            notes: "",
            setNotes: () => {},
            submit: () => {},
          },
        },
      }),
    );

    const screen = findByName(tree, "Screen")[0];
    assert.ok(screen, "MemberProgressScreenView should render a Screen");
    assert.notEqual(screen.props.dark, true);
    assert.equal(flattenStyle(screen.props.style).backgroundColor, isDark ? "#000000" : "#F2F2F7");
    assert.equal(flattenStyle(screen.props.contentContainerStyle).backgroundColor, isDark ? "#000000" : "#F2F2F7");

    const inputs = findByName(tree, "TextInput");
    assert.ok(inputs.length > 0, "MemberProgressScreenView should render measurement inputs");
    for (const input of inputs) {
      assert.notEqual(input.props.placeholderTextColor, "#1C1C1E");
      assert.notEqual(input.props.placeholderTextColor, "#F2F2F7");
    }
  }
});

test("MemberTrainerScreenView adapts canvas, cards, and Next Available slot banner in Light and Dark themes", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const mod = loader.loadFile(path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"));
    const tree = loader.runner.run(() =>
      mod.MemberTrainerScreenView({
        model: {
          kind: "view1",
          props: {
            styles: {},
            queryRefresh: () => undefined,
            query: {
              isLoading: false,
              isRefetching: false,
              isError: false,
              refetch: () => {},
              data: {
                trainer_uuid: "t1",
                full_name: "Coach Rohit",
                specialization: "Strength",
                rating: 4.9,
                available_slots: [{ day: "Monday", time: "07:00 AM" }],
              },
            },
            workoutsQuery: { data: [] },
            mealsQuery: { data: [] },
            dashboardQuery: { data: {} },
            profileQuery: { data: {} },
            notificationsQuery: { data: [] },
            attendanceQuery: { data: [] },
            user: { full_name: "Test Member", gym_name: "PulseFit" },
            feedbackQuery: { data: [] },
            saveFeedback: { isPending: false, mutate: () => {} },
            rating: 5,
            setRating: () => {},
            comment: "",
            setComment: () => {},
            navigation: { navigate: () => {} },
          },
        },
      }),
    );

    const screen = findByName(tree, "Screen")[0];
    assert.ok(screen, "MemberTrainerScreenView should render a Screen");
    assert.notEqual(screen.props.dark, true);
    assert.equal(flattenStyle(screen.props.style).backgroundColor, isDark ? "#000000" : "#F2F2F7");
    assert.equal(flattenStyle(screen.props.contentContainerStyle).backgroundColor, isDark ? "#000000" : "#F2F2F7");

    // Ensure no blue-on-blue slot container exists
    const solidBlueBoxes = findAll(
      tree,
      (el) => getElementName(el) === "View" && flattenStyle(el.props.style).backgroundColor === "#007AFF" && flattenStyle(el.props.style).borderRadius === 16,
    );
    assert.equal(solidBlueBoxes.length, 0, "Slot banner must not render solid blue-on-blue container");
  }
});

test("MemberNotificationsScreenView, MemberGoalsScreenView, and MemberRewardsScreenView adapt to Light and Dark themes", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const mod = loader.loadFile(path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"));
    const expectedBg = isDark ? "#000000" : "#F2F2F7";

    const notifTree = loader.runner.run(() =>
      mod.MemberNotificationsScreenView({
        model: {
          kind: "view1",
          props: {
            styles: {},
            queryRefresh: () => undefined,
            query: { isLoading: false, isRefetching: false, isError: false, data: [], refetch: () => {} },
            unreadOnly: false,
            setUnreadOnly: () => {},
            markRead: { mutate: () => {} },
            markAllRead: { isPending: false, mutate: () => {} },
            dismissNotification: { mutate: () => {} },
            clearAll: { isPending: false, mutate: () => {} },
          },
        },
      }),
    );
    const notifScreen = findByName(notifTree, "Screen")[0];
    assert.ok(notifScreen);
    assert.equal(flattenStyle(notifScreen.props.style).backgroundColor, expectedBg);
    assert.equal(flattenStyle(notifScreen.props.contentContainerStyle).backgroundColor, expectedBg);

    const goalsTree = loader.runner.run(() =>
      mod.MemberGoalsScreenView({
        model: {
          kind: "view1",
          props: {
            queryRefresh: () => undefined,
            query: { isLoading: false, isRefetching: false, isError: false, data: [], refetch: () => {} },
            createGoal: { isPending: false, mutate: () => {} },
            updateGoal: { isPending: false, mutate: () => {} },
          },
        },
      }),
    );
    const goalsScreen = findByName(goalsTree, "Screen")[0];
    assert.ok(goalsScreen);
    assert.equal(flattenStyle(goalsScreen.props.style).backgroundColor, expectedBg);
    assert.equal(flattenStyle(goalsScreen.props.contentContainerStyle).backgroundColor, expectedBg);

    const rewardsTree = loader.runner.run(() =>
      mod.MemberRewardsScreenView({
        model: {
          kind: "view1",
          props: {
            styles: {},
            queryRefresh: () => undefined,
            query: { isLoading: false, isRefetching: false, isError: false, data: [], refetch: () => {} },
            gamificationQuery: { data: { points: 250, streak_days: 5, badges: [], challenges: [] } },
            attendanceQuery: { data: [] },
            workoutsQuery: { data: [] },
            mealsQuery: { data: [] },
            activityQuery: { data: { today: { steps: 3200, calories: 320 }, history: [] } },
            profileQuery: { data: {} },
            redeemPerk: { isPending: false, mutate: () => {} },
            navigation: { navigate: () => {} },
            user: { full_name: "Test Member", gym_name: "PulseFit" },
          },
        },
      }),
    );
    const rewardsScreen = findByName(rewardsTree, "Screen")[0];
    assert.ok(rewardsScreen);
    assert.equal(flattenStyle(rewardsScreen.props.style).backgroundColor, expectedBg);
    assert.equal(flattenStyle(rewardsScreen.props.contentContainerStyle).backgroundColor, expectedBg);
  }
});

// ============================================================================
// 3. Member Detail, AI Coach & Activity Widget
// ============================================================================

test("MemberWorkoutDetail, MemberExerciseDetail, and MemberWorkoutCoach views never lock <Screen dark> and use dynamic colors", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const wdMod = loader.loadFile(path.join(mobileDir, "screens/member/MemberWorkoutDetailScreen.tsx"));
    const wdStyles = loader.loadFile(path.join(mobileDir, "styles/screens/member/MemberWorkoutDetailScreen.styles.ts")).createStyles(loader.activeColors);
    const wdTree = loader.runner.run(() =>
      wdMod.MemberWorkoutDetailScreenView({
        model: {
          kind: "view3",
          props: {
            s: wdStyles,
            query: { isRefetching: false, refetch: () => {} },
            navigation: { goBack: () => {}, navigate: () => {} },
            workout: {
              workout_plan_uuid: "wp1",
              workout_plan_name: "Upper Body",
              goal: "Strength",
              level: "Intermediate",
              completed_workouts: 3,
              missed_workouts: 0,
              weekly_consistency: 80,
            },
            Action: () => null,
            planStatus: () => "Active",
            stacked: true,
            heroImage: 1,
            exercises: [],
            Info: () => null,
            duration: 45,
            focus: "Upper Body",
            equipment: "Dumbbells",
            setTab: () => {},
            tab: "plan",
            ExercisePanel: () => null,
            Panel: () => null,
            muscleImages: { full: 1 },
            muscleKey: "full",
            Summary: () => null,
            totalSets: 12,
            totalRepsLow: 100,
            Tips: () => null,
            ProgressChart: () => null,
          },
        },
      }),
    );
    const wdScreen = findByName(wdTree, "Screen")[0];
    assert.ok(wdScreen);
    assert.notEqual(wdScreen.props.dark, true, "MemberWorkoutDetailScreenView must not force dark prop");
    assert.equal(wdStyles.overview.backgroundColor, isDark ? "#1C1C1E" : "#FFFFFF");
    assert.equal(wdStyles.screen.backgroundColor, isDark ? "#000000" : "#F2F2F7");

    const edMod = loader.loadFile(path.join(mobileDir, "screens/member/MemberExerciseDetailScreen.tsx"));
    const edStyles = loader.loadFile(path.join(mobileDir, "styles/screens/member/MemberExerciseDetailScreen.styles.ts")).createStyles(loader.activeColors);
    const edTree = loader.runner.run(() =>
      edMod.MemberExerciseDetailScreenView({
        model: {
          kind: "view2",
          props: {
            s: edStyles,
            query: { error: null },
            Button: () => null,
            navigation: { goBack: () => {} },
          },
        },
      }),
    );
    const edScreen = findByName(edTree, "Screen")[0];
    assert.ok(edScreen);
    assert.notEqual(edScreen.props.dark, true, "MemberExerciseDetailScreenView must not force dark prop");
    assert.equal(edStyles.screen.backgroundColor, isDark ? "#000000" : "#F2F2F7");

    const coachStylesMod = loader.loadFile(path.join(mobileDir, "styles/screens/member/MemberWorkoutCoachScreen.styles.ts"));
    const coachStyles = coachStylesMod.createStyles(loader.activeColors);
    assert.equal(coachStyles.screen.backgroundColor, isDark ? "#000000" : "#F2F2F7");
    assert.equal(coachStyles.title.color, isDark ? "#FFFFFF" : "#000000");
    assert.equal(coachStyles.stage.backgroundColor, "#000000", "Camera stage remains dark intentionally");
  }
});

test("MemberMobileActivity adapts ring track, cards, and sensor footnote in Light and Dark themes", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const mod = loader.loadFile(path.join(mobileDir, "components/member/MemberMobileActivity.tsx"));
    const tree = loader.runner.run(() =>
      mod.MemberMobileActivity({
        calories: 320,
        target: 600,
        loading: false,
        unavailable: false,
        onGoal: () => {},
        onWorkout: () => {},
      }),
    );
    const trackCircle = findAll(tree, (el) => getElementName(el) === "Circle" && el.props.strokeWidth === 30)[0];
    assert.ok(trackCircle);
    assert.equal(trackCircle.props.stroke, isDark ? "rgba(255, 255, 255, 0.12)" : "#F2F2F7");

    const pressables = findByName(tree, "Pressable");
    const moveCard = pressables.find((p) => p.props.accessibilityLabel?.includes("Activity Ring"));
    assert.equal(flattenStyle(moveCard.props.style).backgroundColor, isDark ? "#1C1C1E" : "#FFFFFF");
  }
});

// ============================================================================
// 4. Gym Owner & Staff Screens and Styles
// ============================================================================

test("Owner MembershipPlanScreenView & styles use theme canvas and high-contrast badges/buttons", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });
    const stylesMod = loader.loadFile(path.join(mobileDir, "styles/screens/saas/MembershipPlanScreen.styles.ts"));
    const styles = stylesMod.createStyles(loader.activeColors, 390);
    const viewMod = loader.loadFile(path.join(mobileDir, "screens/saas/MembershipPlanScreen.tsx"));

    assert.equal(styles.createPlanBtnText.color, "#FFFFFF");
    assert.equal(styles.popularBadgeText.color, "#FFFFFF");
    assert.equal(styles.bottomSubmitBtnText.color, "#FFFFFF");
    assert.notEqual(styles.savedActiveBadge.backgroundColor, styles.savedActiveBadgeText.color);
    assert.notEqual(styles.savedCountBadge.backgroundColor, "#007AFF");

    const tree = loader.runner.run(() =>
      viewMod.MembershipPlanScreenView({
        model: {
          kind: "view2",
          props: {
            styles,
            query: { isLoading: false },
            colors: loader.activeColors,
            plans: [
              {
                id: "standard-template",
                name: "Standard Plan",
                description: "All access",
                price_cents: 199900,
                currency: "INR",
                duration_days: 30,
                features: ["Gym Access"],
                is_popular: true,
              },
            ],
            setEditingPlan: () => {},
            setDetailsPlan: () => {},
            detailsPlan: null,
            editingPlan: null,
            queryClient: { invalidateQueries: () => {} },
          },
        },
      }),
    );
    const scroll = findByName(tree, "ScrollView")[0];
    assert.equal(flattenStyle(scroll.props.style).backgroundColor, isDark ? "#000000" : "#F2F2F7");
  }
});

test("Owner PaymentScreenView, ReportsScreenView, and InvitationManagementScreenView adapt cleanly to Light and Dark", () => {
  for (const isDark of [false, true]) {
    const loader = createLoader({ isDark });

    // Payments
    const payStyles = loader.loadFile(path.join(mobileDir, "styles/screens/saas/PaymentScreen.styles.ts")).makeStyles(loader.activeColors, 390);
    const payView = loader.loadFile(path.join(mobileDir, "screens/saas/PaymentScreen.tsx"));
    assert.equal(payStyles.recordPaymentButtonText.color, "#FFFFFF");
    assert.equal(payStyles.activeTabText.color, "#FFFFFF");
    assert.equal(payStyles.submitRecordButtonText.color, "#FFFFFF");
    assert.notEqual(payStyles.paymentPaidBadge.backgroundColor, payStyles.paymentPaidBadgeText.color);

    const payTree = loader.runner.run(() =>
      payView.PaymentScreenView({
        model: {
          kind: "view3",
          props: {
            styles: payStyles,
            colors: loader.activeColors,
            search: "",
            setSearch: () => {},
            total: 50000,
            pending: 0,
            members: [],
            setTab: () => {},
            tab: "all",
            plans: [],
            shown: [],
            payments: [],
            setShowMembers: () => {},
            member: null,
            showMembers: false,
            memberSearch: "",
            setMemberSearch: () => {},
            setMemberId: () => {},
            setPlanId: () => {},
            planId: "",
            amount: "0",
            setAmount: () => {},
            setMethod: () => {},
            method: "cash",
            notice: null,
            save: { isPending: false, error: null, mutate: () => {} },
          },
        },
      }),
    );
    const payScroll = findByName(payTree, "ScrollView")[0];
    assert.equal(flattenStyle(payScroll.props.style).backgroundColor, isDark ? "#000000" : "#F2F2F7");

    // Reports
    const repStyles = loader.loadFile(path.join(mobileDir, "styles/screens/saas/ReportsScreen.styles.ts")).createStyles(loader.activeColors);
    assert.equal(repStyles.exportBtnText.color, isDark ? "#FFFFFF" : "#000000");
    assert.equal(repStyles.card.backgroundColor, isDark ? "#1C1C1E" : "#FFFFFF");
    assert.equal(repStyles.kpiCard.backgroundColor, isDark ? "#1C1C1E" : "#FFFFFF");

    // Invitations
    const invStyles = loader.loadFile(path.join(mobileDir, "styles/screens/saas/InvitationManagementScreen.styles.ts")).createStyles(loader.activeColors);
    const invView = loader.loadFile(path.join(mobileDir, "screens/saas/InvitationManagementScreen.tsx"));
    assert.equal(invStyles.page.backgroundColor, isDark ? "#000000" : "#F2F2F7");
    assert.equal(invStyles.primaryCtaText.color, "#FFFFFF");
    assert.equal(invStyles.roleTextActive.color, "#FFFFFF");
    assert.equal(invStyles.filterPillTextSelected.color, "#FFFFFF");
    assert.notEqual(invStyles.proBadge.backgroundColor, invStyles.proBadgeText.color);
    assert.notEqual(invStyles.badgeUsed.backgroundColor, invStyles.badgeTextUsed.color);
    assert.notEqual(invStyles.badgeActive.backgroundColor, invStyles.badgeTextActive.color);

    const totalStatTree = loader.runner.run(() =>
      invView.InviteStatView({
        model: {
          kind: "view1",
          props: {
            onPress: () => {},
            styles: invStyles,
            active: true,
            color: "#E91E63",
            icon: "mail-outline",
            label: "Total invitations",
            value: "12",
          },
        },
      }),
    );
    const statValueText = findAll(totalStatTree, (el) => getElementName(el) === "Text" && textContent(el) === "12")[0];
    assert.equal(flattenStyle(statValueText.props.style).color, isDark ? "#FFFFFF" : "#000000");
  }
});

test("Owner Profile, Settings, GymPanels, MemberList, Staff, and Trainers styles adapt cleanly in Light and Dark themes", () => {
  const { loadFile, lightColors, darkColors } = createLoader({ isDark: false });

  const profileStylesMod = loadFile(path.join(mobileDir, "styles/screens/saas/ProfileScreen.styles.ts"));
  assert.equal(profileStylesMod.createStyles(lightColors).screen.backgroundColor, "#F2F2F7");
  assert.equal(profileStylesMod.createStyles(darkColors).screen.backgroundColor, "#000000");
  assert.equal(profileStylesMod.createStyles(lightColors).headerTitle.color, "#000000");
  assert.equal(profileStylesMod.createStyles(darkColors).headerTitle.color, "#FFFFFF");
  assert.equal(profileStylesMod.createStyles(lightColors).menuGroup.backgroundColor, "#FFFFFF");
  assert.equal(profileStylesMod.createStyles(darkColors).menuGroup.backgroundColor, "#1C1C1E");

  const settingsStylesMod = loadFile(path.join(mobileDir, "styles/screens/saas/SettingsScreen.styles.ts"));
  const sLight = settingsStylesMod.createSimpleSettingsStyles(lightColors);
  const sDark = settingsStylesMod.createSimpleSettingsStyles(darkColors);
  assert.equal(sLight.customScreen.backgroundColor, "#F2F2F7");
  assert.equal(sDark.customScreen.backgroundColor, "#000000");
  assert.equal(sLight.pageTitle.color, "#000000");
  assert.equal(sDark.pageTitle.color, "#FFFFFF");
  assert.equal(sLight.inputDark.color, "#000000");
  assert.equal(sDark.inputDark.color, "#FFFFFF");

  const gymPanelsMod = loadFile(path.join(mobileDir, "styles/features/operations/GymPanels.styles.ts"));
  assert.equal(gymPanelsMod.createDetailStyles(lightColors, 390).alert.backgroundColor, "#FFFFFF");
  assert.equal(gymPanelsMod.createDetailStyles(darkColors, 390).alert.backgroundColor, "#1C1C1E");

  const memberListMod = loadFile(path.join(mobileDir, "styles/screens/saas/MemberListScreen.styles.ts"));
  const mlLight = memberListMod.createReferenceMemberListStyles(lightColors);
  assert.equal(mlLight.addMemberText.color, "#FFFFFF");
  assert.equal(mlLight.tabActiveText.color, "#FFFFFF");
  assert.equal(mlLight.planBadgePremiumText.color, "#FFFFFF");

  const staffMod = loadFile(path.join(mobileDir, "styles/screens/saas/StaffScreen.styles.ts"));
  assert.equal(staffMod.createReferenceStaffStyles(lightColors).inviteButtonText.color, "#FFFFFF");

  const trainersMod = loadFile(path.join(mobileDir, "styles/screens/saas/TrainersScreen.styles.ts"));
  const trLight = trainersMod.createReferenceTrainersStyles(lightColors);
  assert.equal(trLight.addPillText.color, "#FFFFFF");
  assert.equal(trLight.tabTextActive.color, "#FFFFFF");
  assert.equal(trLight.cardAvatarText.color, "#FFFFFF");
});

// ============================================================================
// 5. App-Wide Static Regression Guards across ALL Mobile UI Files
// ============================================================================

test("App-wide static guard: zero forced <Screen dark>, zero hardcoded placeholderTextColor, zero #F2F2F7 text, and strict 8-color base palette", () => {
  const allowedHex = new Set([
    "#F2F2F7",
    "#FFFFFF",
    "#FFF",
    "#000000",
    "#000",
    "#1C1C1E",
    "#E91E63",
    "#007AFF",
    "#34C759",
    "#FF3B30",
  ]);

  const files = walkMobileSourceFiles(mobileDir);
  assert.ok(files.length >= 100, "Expected to audit full mobile UI tree");

  const violations = [];
  for (const file of files) {
    const rel = path.relative(mobileDir, file).replace(/\\/g, "/");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

    lines.forEach((line, idx) => {
      const ln = idx + 1;

      if (/<Screen\b[^>]*\bdark\b/.test(line)) {
        violations.push(`${rel}:${ln} forces <Screen dark>`);
      }

      if (/placeholderTextColor\s*=\s*["']#/.test(line)) {
        violations.push(`${rel}:${ln} hardcodes placeholderTextColor hex`);
      }

      if (/(?<![A-Za-z])(?:color\s*:\s*|color\s*=\s*)["']#F2F2F7["']/i.test(line) && !/isDark|dark\s*\?/.test(line)) {
        violations.push(`${rel}:${ln} uses unconditional #F2F2F7 text/icon color`);
      }

      const hexMatches = line.match(/#[0-9A-Fa-f]{3,8}\b/g) || [];
      for (const hex of hexMatches) {
        const up = hex.toUpperCase();
        // Allow 8-digit hex only if base 6 digits are in the 8-color base palette
        const base6 = up.length === 9 ? up.slice(0, 7) : up;
        if (!allowedHex.has(base6)) {
          violations.push(`${rel}:${ln} uses off-palette hex ${hex}`);
        }
      }
    });
  }

  assert.deepEqual(violations, [], `Found mobile theme violations:\n${violations.join("\n")}`);
});
