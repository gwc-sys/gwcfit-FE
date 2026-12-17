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

async function flushMicrotasks(rounds = 4) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

function createNativeMock(overrides = {}) {
  const os = overrides.os ?? "ios";
  const width = overrides.width ?? 390;
  const height = overrides.height ?? 844;
  const openSettingsCalls = overrides.openSettingsCalls ?? [];
  const rn = {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    AppState: {
      currentState: "active",
      addEventListener: () => ({ remove: () => {} }),
    },
    Image: createHostComponent("Image"),
    Linking: {
      openSettings: () => openSettingsCalls.push("openSettings"),
    },
    Modal: createHostComponent("Modal"),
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

function loadDailyGoalMetrics() {
  return compileModule(path.join(srcDir, "utils/dailyGoalMetrics.ts"), (id) => require(id));
}

function loadMobilePermissionsUtil() {
  return compileModule(path.join(srcDir, "utils/mobilePermissions.ts"), (id) => require(id));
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

function loadPermissionsModal(options = {}) {
  const { isDark = false, rn = createNativeMock() } = options;
  const mobileTheme = loadMobileTheme(rn);
  return compileModule(
    path.join(mobileDir, "components/PermissionsOnboardingModal.tsx"),
    (id) => {
      if (id === "react") return React;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.endsWith("AppThemeProvider")) return { useAppTheme: () => ({ isDark }) };
      if (id.endsWith("theme/theme")) return mobileTheme;
      if (id.endsWith("AdaptiveGlassSurface")) {
        return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      }
      if (id.endsWith("NativePressable")) return { Pressable: createHostComponent("Pressable") };
      throw new Error(`Unexpected import in PermissionsOnboardingModal: ${id}`);
    },
  );
}

function loadMobileSummaryView(options = {}) {
  const { isDark = false, reactRuntime = React, rn = createNativeMock() } = options;
  const dailyGoalMetrics = loadDailyGoalMetrics();
  const membershipExpiry = compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), () => ({}));
  const mobileTheme = loadMobileTheme(rn);
  const permissionsModalModule = loadPermissionsModal({ isDark, rn });

  return compileModule(path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"), (id) => {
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
    if (id.endsWith("PermissionsOnboardingModal")) return permissionsModalModule;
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

// ============================================================================
// UNIT TESTS — Real Sensor Distance, ACSM Calorie Burn, & Permission Logic
// ============================================================================

test("Unit 1: Sensor step math matches backend distance (0.75 m/step) and ACSM calorie burn (0.5 kcal/kg/km)", () => {
  const m = loadDailyGoalMetrics();

  // Exact match with backend/app/services/member_activity.py
  assert.equal(m.estimateDistanceKmFromSteps(1000), 0.75);
  assert.equal(m.estimateDistanceKmFromSteps(10000), 7.5);
  assert.equal(m.estimateDistanceKmFromSteps(0), 0);

  // ACSM walking energy: 10,000 steps * 0.00075 km * 70 kg * 0.5 = 262.5 -> 263 kcal
  assert.equal(m.estimateCaloriesFromSteps(10000, 70), 263);
  // Heavier member (80 kg): 10,000 * 0.00075 * 80 * 0.5 = 300 kcal
  assert.equal(m.estimateCaloriesFromSteps(10000, 80), 300);
  // Inverse step count for 300 kcal at 80 kg = 10,000 steps
  assert.equal(m.estimateStepsForCalories(300, 80), 10000);

  // Live sensor steps exceeding older backend snapshot add delta distance + delta kcal immediately
  const summary = m.computeDailyGoalSummary(
    {
      sensorSteps: 6000,
      weightKg: 80,
      dailyActivity: { steps: 4000, distance_km: 3.0, calories_completed: 120 },
      todayCalories: 120,
    },
    "steps",
    { steps: 10000, distanceKm: 6.5, workoutMinutes: 30, caloriesKcal: 400 },
  );
  assert.equal(summary.stepsCount, 6000, "Must use fresher live sensor step count");
  assert.equal(summary.distanceKmDisplay, "4.50", "3.0 km backend + 2000 * 0.00075 live delta = 4.50 km");
  assert.equal(summary.activeCalories, 180, "120 backend + 60 kcal from 2000 delta steps at 80 kg");
  assert.equal(summary.caloriesGoal, 400);
  assert.equal(summary.caloriesPercent, 45);
});

test("Unit 2: sanitizeDailyCaloriesTarget clamps custom burn targets safely to 50..5000 kcal", () => {
  const m = loadDailyGoalMetrics();
  assert.equal(m.sanitizeDailyCaloriesTarget(450), 450);
  assert.equal(m.sanitizeDailyCaloriesTarget(10), 50);
  assert.equal(m.sanitizeDailyCaloriesTarget(99999), 5000);
  assert.equal(m.sanitizeDailyCaloriesTarget(-100), 300);
  assert.equal(m.sanitizeDailyCaloriesTarget(Number.NaN), 300);
});

test("Unit 3: mobilePermissions pure gating logic shows onboarding ONLY on first mobile open when undetermined", () => {
  const p = loadMobilePermissionsUtil();

  // First open on iOS with undetermined permissions -> SHOW
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "ios",
      onboardingLoaded: true,
      onboardingCompleted: false,
      statuses: { motion: "undetermined", notifications: "undetermined", camera: "undetermined" },
    }),
    true,
  );

  // Still loading storage or OS checks -> DO NOT SHOW prematurely
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "ios",
      onboardingLoaded: false,
      onboardingCompleted: false,
      statuses: { motion: "undetermined", notifications: "undetermined", camera: "undetermined" },
    }),
    false,
  );
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "android",
      onboardingLoaded: true,
      onboardingCompleted: false,
      statuses: { motion: "checking", notifications: "undetermined", camera: "undetermined" },
    }),
    false,
  );

  // Already completed onboarding -> DO NOT SPAM on subsequent opens
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "ios",
      onboardingLoaded: true,
      onboardingCompleted: true,
      statuses: { motion: "denied", notifications: "denied", camera: "undetermined" },
    }),
    false,
  );

  // Web platform -> never show native mobile modal
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "web",
      onboardingLoaded: true,
      onboardingCompleted: false,
      statuses: { motion: "undetermined", notifications: "undetermined", camera: "undetermined" },
    }),
    false,
  );

  // All permissions already granted -> no onboarding needed
  assert.equal(
    p.shouldShowPermissionsOnboarding({
      platformOS: "android",
      onboardingLoaded: true,
      onboardingCompleted: false,
      statuses: { motion: "granted", notifications: "granted", camera: "granted" },
    }),
    false,
  );
});

test("Unit 4: PermissionsOnboardingModal renders Motion, Notifications, and Camera rows and wires all actions", () => {
  const { PermissionsOnboardingModal } = loadPermissionsModal({ isDark: false });
  const calls = [];

  // Hidden when visible=false
  const hidden = renderTree(PermissionsOnboardingModal({ visible: false }));
  assert.equal(hidden, null);

  // Visible with mixed statuses
  const tree = renderTree(
    PermissionsOnboardingModal({
      visible: true,
      statuses: { motion: "undetermined", notifications: "denied", camera: "granted" },
      onRequestMotion: () => calls.push("motion"),
      onRequestNotifications: () => calls.push("notifications"),
      onRequestCamera: () => calls.push("camera"),
      onAllowAll: () => calls.push("allowAll"),
      onDismiss: () => calls.push("dismiss"),
      onOpenSettings: () => calls.push("settings"),
    }),
  );

  const text = collectText(tree);
  assert.ok(text.includes("Allow PulseFit Access"));
  assert.ok(text.includes("Motion & Step Sensor"));
  assert.ok(text.includes("Notifications"));
  assert.ok(text.includes("Camera (QR Pass & Coach)"));
  assert.ok(text.includes("Allowed"));
  assert.ok(text.includes("Settings"));

  const allowMotion = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Allow Motion Sensor",
  )[0];
  const openSettings = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Open Settings for Notifications",
  )[0];
  const allowAll = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Allow All Permissions",
  )[0];
  const skipBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Skip Permissions For Now",
  )[0];

  allowMotion.props.onPress();
  openSettings.props.onPress();
  allowAll.props.onPress();
  skipBtn.props.onPress();
  assert.deepEqual(calls, ["motion", "settings", "allowAll", "dismiss"]);
});

test("Unit 5: Custom Steps input + Daily Calorie Burn (kcal/day) editor updates ring, fixed Steps card, and kcal chip", () => {
  const hooks = createHookRunner();
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: hooks.runtime,
  });

  const targetCalls = [];
  const calorieCalls = [];

  const render = () =>
    renderTree(
      hooks.run(() =>
        MemberDashboardScreenView({
          model: {
            kind: "view1",
            props: {
              sensorSteps: 4000,
              sensorStatus: "tracking",
              motionPermissionGranted: true,
              memberWeightKg: 80,
              dailyActivity: { steps: 4000, distance_km: 3.0, calories_completed: 120 },
              todayCalories: 120,
              memberName: "Aarav Sharma",
              formatNumber: (n) => new Intl.NumberFormat("en-US").format(n),
              setDailyGoalTarget: (metric, val) => targetCalls.push({ metric, val }),
              setDailyCaloriesGoal: (kcal) => calorieCalls.push(kcal),
            },
          },
        }),
      ),
    );

  // Tap kcal chip to open Set Goal editor
  let tree = render();
  assert.ok(collectText(tree).includes("Live Sensor"));
  assert.ok(collectText(tree).includes("120 / 300 kcal"));

  const kcalChip = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Edit daily calorie burn goal",
  )[0];
  kcalChip.props.onPress();
  tree = render();

  assert.ok(collectText(tree).includes("Daily Burn Goal (kcal/day)"));

  // Type custom Steps target (7500) and press Apply
  const stepsInput = collectNodes(
    tree,
    (n) => n.type === "TextInput" && n.props?.accessibilityLabel === "Custom Steps goal input",
  )[0];
  stepsInput.props.onChangeText("7500");
  tree = render();

  const applyStepsBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Apply custom Steps goal",
  )[0];
  applyStepsBtn.props.onPress();
  tree = render();

  assert.deepEqual(targetCalls, [{ metric: "steps", val: 7500 }]);
  assert.ok(collectText(tree).includes("Goal: 7,500"));
  assert.ok(collectText(tree).includes("/ 7,500 steps"));

  // Type custom Daily Calorie Burn target (550) and press Save
  const kcalInput = collectNodes(
    tree,
    (n) => n.type === "TextInput" && n.props?.accessibilityLabel === "Custom daily calorie burn input",
  )[0];
  kcalInput.props.onChangeText("550");
  tree = render();

  const saveKcalBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Save custom calorie burn goal",
  )[0];
  saveKcalBtn.props.onPress();
  tree = render();

  assert.deepEqual(calorieCalls, [550]);
  assert.ok(collectText(tree).includes("120 / 550 kcal"));
});

// ============================================================================
// INTEGRATION TESTS — Real Permissions + Real Pedometer + Real Controller + View
// ============================================================================

function createFullSensorPermissionsHarness({
  initialStore = new Map(),
  userId = "member-77",
  os = "android",
  initialOsPermissions = {
    motion: { granted: false, status: "undetermined", canAskAgain: true },
    notifications: { granted: false, status: "undetermined", canAskAgain: true },
    camera: { granted: false, status: "undetermined", canAskAgain: true },
  },
  memberWeight = 80,
  existingGoals = [],
} = {}) {
  const controllerHooks = createHookRunner();
  const viewHooks = createHookRunner();
  const secureStoreMap = initialStore;
  const openSettingsCalls = [];
  const osPermissions = {
    motion: { ...initialOsPermissions.motion },
    notifications: { ...initialOsPermissions.notifications },
    camera: { ...initialOsPermissions.camera },
  };
  const counters = {
    motionRequests: 0,
    notificationRequests: 0,
    cameraRequests: 0,
    watchStepCountSubscriptions: 0,
    notificationDeliveryRegistrations: 0,
    createdGoals: [],
    updatedGoals: [],
  };

  let stepWatchCallback = null;
  const rn = createNativeMock({ os, openSettingsCalls });
  const dailyGoalMetrics = loadDailyGoalMetrics();
  const mobilePermissionsUtil = loadMobilePermissionsUtil();
  const mobileTheme = loadMobileTheme(rn);

  const authStoreModule = {
    useAuthStore: (selector) =>
      selector({ user: { id: userId, full_name: "Aarav Sharma" } }),
  };

  const secureStoreMock = {
    getItemAsync: async (key) => (secureStoreMap.has(key) ? secureStoreMap.get(key) : null),
    setItemAsync: async (key, value) => {
      secureStoreMap.set(key, value);
    },
  };

  const pedometerMock = {
    getPermissionsAsync: async () => ({ ...osPermissions.motion }),
    requestPermissionsAsync: async () => {
      counters.motionRequests += 1;
      osPermissions.motion = { granted: true, status: "granted", canAskAgain: true };
      return { ...osPermissions.motion };
    },
    isAvailableAsync: async () => true,
    getStepCountAsync: async () => ({ steps: 0 }),
    watchStepCount: (cb) => {
      counters.watchStepCountSubscriptions += 1;
      stepWatchCallback = cb;
      return {
        remove: () => {
          if (stepWatchCallback === cb) stepWatchCallback = null;
        },
      };
    },
  };

  const accelerometerMock = {
    isAvailableAsync: async () => false,
    setUpdateInterval: () => {},
    addListener: () => ({ remove: () => {} }),
  };

  const notificationsMock = {
    getPermissionsAsync: async () => ({ ...osPermissions.notifications }),
    requestPermissionsAsync: async () => {
      counters.notificationRequests += 1;
      osPermissions.notifications = { granted: true, status: "granted", canAskAgain: true };
      return { ...osPermissions.notifications };
    },
  };

  const cameraMock = {
    Camera: {
      getCameraPermissionsAsync: async () => ({ ...osPermissions.camera }),
      requestCameraPermissionsAsync: async () => {
        counters.cameraRequests += 1;
        osPermissions.camera = { granted: true, status: "granted", canAskAgain: true };
        return { ...osPermissions.camera };
      },
    },
  };

  // Real hooks compiled against controllerHooks.runtime
  const dailyGoalHookModule = compileModule(
    path.join(srcDir, "hooks/useMemberDailyGoal.ts"),
    (id) => {
      if (id === "react") return controllerHooks.runtime;
      if (id === "react-native") return rn;
      if (id === "expo-secure-store") return secureStoreMock;
      if (id.endsWith("useAuthStore")) return authStoreModule;
      if (id.endsWith("dailyGoalMetrics")) return dailyGoalMetrics;
    if (id.endsWith("membershipExpiry")) return membershipExpiry;
      throw new Error(`Unexpected import in useMemberDailyGoal: ${id}`);
    },
  );

  const androidStepDetectorModule = compileModule(
    path.join(srcDir, "utils/androidStepDetector.ts"),
    () => {
      throw new Error("androidStepDetector must remain dependency-free");
    },
  );

  const dailyStepsHookModule = compileModule(
    path.join(srcDir, "hooks/useDailySteps.ts"),
    (id) => {
      if (id === "react") return controllerHooks.runtime;
      if (id === "react-native") return rn;
      if (id === "expo-sensors") return { Pedometer: pedometerMock, Accelerometer: accelerometerMock };
      if (id === "expo-secure-store") return secureStoreMock;
      if (id.endsWith("services/fitnessSensors")) {
        return {
          detectSensorCapabilities: async () => ({
            platform: os,
            isExpoGo: false,
            pedometerAvailable: true,
            accelerometerAvailable: false,
            healthPlatform: os === "ios" ? "health_kit" : "health_connect",
            healthPlatformAvailable: false,
            healthPlatformReason: null,
            locationAvailable: false,
            backgroundLocationAvailable: false,
          }),
          getOptionalLocationModule: () => null,
          requestHealthPlatformAuthorization: async () => "unavailable",
          readAuthorizedHealthDaySnapshot: async () => null,
        };
      }
      if (id.endsWith("useAuthStore")) return authStoreModule;
      if (id.endsWith("utils/androidStepDetector")) return androidStepDetectorModule;
      throw new Error(`Unexpected import in useDailySteps: ${id}`);
    },
  );

  const mobilePermissionsHookModule = compileModule(
    path.join(srcDir, "hooks/useMobilePermissions.ts"),
    (id) => {
      if (id === "react") return controllerHooks.runtime;
      if (id === "react-native") return rn;
      if (id === "expo-constants") return { appOwnership: "standalone", executionEnvironment: "standalone" };
      if (id === "expo-camera") return cameraMock;
      if (id === "expo-sensors") return { Pedometer: pedometerMock };
      if (id === "expo-notifications") return notificationsMock;
      if (id === "expo-secure-store") return secureStoreMock;
      if (id.endsWith("services/fitnessSensors")) {
        return {
          detectSensorCapabilities: async () => ({
            platform: os,
            isExpoGo: false,
            pedometerAvailable: true,
            accelerometerAvailable: false,
            healthPlatform: os === "ios" ? "health_kit" : "health_connect",
            healthPlatformAvailable: false,
            healthPlatformReason: null,
            locationAvailable: false,
            backgroundLocationAvailable: false,
          }),
          getOptionalLocationModule: () => null,
          requestHealthPlatformAuthorization: async () => "unavailable",
          readAuthorizedHealthDaySnapshot: async () => null,
        };
      }
      if (id.endsWith("notificationDelivery")) {
        return {
          enableNotificationDelivery: async () => {
            counters.notificationDeliveryRegistrations += 1;
            return "enabled";
          },
        };
      }
      if (id.endsWith("useAuthStore")) return authStoreModule;
      if (id.endsWith("mobilePermissions")) return mobilePermissionsUtil;
      throw new Error(`Unexpected import in useMobilePermissions: ${id}`);
    },
  );

  // Real Mobile View + Modal
  const { MemberDashboardScreenView } = loadMobileSummaryView({
    isDark: false,
    reactRuntime: viewHooks.runtime,
    rn,
  });

  // Real Controller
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
      if (id === "@react-navigation/native") return { useNavigation: () => ({ navigate: () => {} }) };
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
      if (id.endsWith("assets/images")) return { images: { strengthCategory: 1, groupTraining: 2, high56: 3 } };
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
          useMemberDashboard: () => makeQuery({ member_name: "Aarav Sharma", fitness_goal_progress: 40 }),
          useMemberActivity: () =>
            makeQuery({
              today: {
                steps: 0,
                distance_km: 0,
                calories_completed: 0,
                calories_target: 0,
                calorie_estimate_weight_kg: memberWeight,
                activity_date: "2026-11-23",
              },
              items: [],
            }),
          useMemberAttendance: () => makeQuery({ monthly_attendance_count: 5 }),
          useMemberWorkouts: () => makeQuery([]),
          useMemberProgress: () => makeQuery([]),
          useMemberProfile: () => makeQuery({ full_name: "Aarav Sharma", weight: memberWeight }),
          useMemberMembership: () => makeQuery(undefined),
          useMemberClasses: () => makeQuery([]),
          useMemberRewards: () => makeQuery([]),
          useMemberGoals: () => makeQuery(existingGoals),
          useMemberNotifications: () => makeQuery([]),
          useMemberTrainer: () => makeQuery(null),
          useMemberMeals: () => makeQuery([]),
          useMemberHealthSettings: () => makeQuery(undefined),
          useUpdateMemberActivityGoals: () => ({ mutate: () => {} }),
          useCreateGoal: () => ({
            mutate: (payload) => counters.createdGoals.push(payload),
          }),
          useUpdateGoal: () => ({
            mutate: (payload) => counters.updatedGoals.push(payload),
          }),
        };
      }
      if (id.endsWith("services/api/member")) return { memberApi: { syncActivity: async () => ({}) } };
      if (id.endsWith("hooks/useDailySteps")) return dailyStepsHookModule;
      if (id.endsWith("hooks/useActivitySync")) {
        return { useActivitySync: () => ({ status: "synced", error: null, retry: async () => {} }) };
      }
      if (id.endsWith("hooks/useMemberDailyGoal")) return dailyGoalHookModule;
      if (id.endsWith("hooks/useMobilePermissions")) return mobilePermissionsHookModule;
      if (id.endsWith("services/api/client")) return { getApiErrorMessage: (e) => String(e) };
      if (id.endsWith("store/useAuthStore")) return authStoreModule;
      if (id.endsWith("theme/AppThemeProvider")) return { useAppTheme: () => ({ isDark: false }) };
      if (id.endsWith("utils/formatters")) return { formatDate: (v) => String(v) };
      if (id.endsWith("theme/theme")) return mobileTheme;
      throw new Error(`Unexpected import in controller: ${id}`);
    },
  );

  function render() {
    const model = controllerHooks.run(() => controllerModule.useMemberDashboardScreenPresentation());
    const tree = viewHooks.run(() => MemberDashboardScreenView({ model }));
    return { model, tree: renderTree(tree) };
  }

  function emitHardwareSteps(cumulativeSteps) {
    assert.ok(stepWatchCallback, "Pedometer.watchStepCount must be subscribed before emitting hardware steps");
    stepWatchCallback({ steps: cumulativeSteps });
  }

  function unmount() {
    controllerHooks.unmount();
    viewHooks.unmount();
  }

  return {
    render,
    unmount,
    emitHardwareSteps,
    counters,
    osPermissions,
    secureStoreMap,
  };
}

test("Integration 1: First-time open asks permissions first, blocks sensors until allowed, then counts real steps, distance & kcal", async () => {
  const sharedStorage = new Map();
  const harness = createFullSensorPermissionsHarness({
    initialStore: sharedStorage,
    userId: "member-77",
    os: "android",
    memberWeight: 80,
  });

  // First mount: passive permission check only — NO OS dialogs auto-triggered, NO sensor tracking yet!
  harness.render();
  await flushMicrotasks();
  let { model, tree } = harness.render();

  assert.equal(harness.counters.motionRequests, 0, "Must NOT auto-request Motion OS permission before asking user");
  assert.equal(harness.counters.notificationRequests, 0, "Must NOT auto-request Notifications before asking user");
  assert.equal(harness.counters.watchStepCountSubscriptions, 0, "Must NOT subscribe to Pedometer before permission is granted");
  assert.equal(model.props.showPermissionsPrompt, true, "First-time Permissions modal must appear on first open");
  assert.ok(collectText(tree).includes("Allow PulseFit Access"));
  assert.ok(collectText(tree).includes("Motion & Step Sensor"));
  assert.ok(collectText(tree).includes("Notifications"));

  // User clicks "Allow All & Start"
  const allowAllBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Allow All Permissions",
  )[0];
  assert.ok(allowAllBtn, "Allow All Permissions button must exist");
  allowAllBtn.props.onPress();
  await flushMicrotasks(8);
  ({ model, tree } = harness.render());
  await flushMicrotasks(6);
  ({ model, tree } = harness.render());

  assert.equal(harness.counters.motionRequests, 1, "Motion permission requested once");
  assert.equal(harness.counters.notificationRequests, 1, "Notification permission requested once");
  assert.equal(harness.counters.cameraRequests, 1, "Camera permission requested once");
  assert.equal(harness.counters.notificationDeliveryRegistrations, 1, "Push delivery registered after notification grant");
  assert.ok(harness.counters.watchStepCountSubscriptions >= 1, "Real Pedometer.watchStepCount starts immediately after grant");
  assert.equal(model.props.showPermissionsPrompt, false, "Permissions modal closes once completed");
  assert.ok(collectText(tree).includes("Live Sensor"));

  // Emit real hardware sensor steps (2,000 steps walked)
  harness.emitHardwareSteps(2000);
  await flushMicrotasks();
  ({ tree } = harness.render());

  const text = collectText(tree);
  assert.ok(text.includes("2,000"), "Summary must reflect 2,000 real hardware sensor steps");
  assert.ok(text.includes("1.50"), "2,000 steps * 0.00075 km = 1.50 km live sensor distance");
  assert.ok(text.includes("60 / 300 kcal"), "2,000 steps * 0.00075 * 80 kg * 0.5 = 60 kcal active burn");
  harness.unmount();

  // Second app open: onboarding already completed & OS granted -> modal does NOT reappear, sensor starts immediately
  const secondOpen = createFullSensorPermissionsHarness({
    initialStore: sharedStorage,
    userId: "member-77",
    os: "android",
    initialOsPermissions: harness.osPermissions,
    memberWeight: 80,
  });
  secondOpen.render();
  await flushMicrotasks(6);
  const secondResult = secondOpen.render();
  assert.equal(secondResult.model.props.showPermissionsPrompt, false, "Onboarding modal must NOT spam on second open");
  assert.equal(secondOpen.counters.motionRequests, 0, "Should not re-prompt already granted permission");
  assert.ok(secondOpen.counters.watchStepCountSubscriptions >= 1, "Already-granted sensor tracks immediately on second open");
  secondOpen.unmount();
});

test("Integration 2: User tapping 'Not Now' keeps sensors off until they tap 'Allow' on Summary banner", async () => {
  const sharedStorage = new Map();
  const harness = createFullSensorPermissionsHarness({
    initialStore: sharedStorage,
    userId: "member-88",
    os: "ios",
  });

  harness.render();
  await flushMicrotasks();
  let { model, tree } = harness.render();
  assert.equal(model.props.showPermissionsPrompt, true);

  // User taps "Not Now"
  const skipBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Skip Permissions For Now",
  )[0];
  skipBtn.props.onPress();
  await flushMicrotasks();
  ({ model, tree } = harness.render());

  assert.equal(model.props.showPermissionsPrompt, false);
  assert.equal(harness.counters.watchStepCountSubscriptions, 0, "Sensors must stay OFF after user declines");
  assert.ok(collectText(tree).includes("Allow Motion Sensor"), "Summary should display non-intrusive opt-in banner");

  // User later decides to allow sensor from the banner
  const enableBannerBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Enable Motion Sensor",
  )[0];
  enableBannerBtn.props.onPress();
  await flushMicrotasks();
  ({ model, tree } = harness.render());
  assert.equal(model.props.showPermissionsPrompt, true, "Tapping Allow banner re-opens Permissions sheet");

  const allowMotionBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Allow Motion Sensor",
  )[0];
  allowMotionBtn.props.onPress();
  await flushMicrotasks(6);
  ({ model, tree } = harness.render());
  await flushMicrotasks(6);
  ({ model, tree } = harness.render());

  assert.equal(model.props.motionPermissionGranted, true);
  assert.ok(harness.counters.watchStepCountSubscriptions >= 1, "Real sensor tracking activates immediately after Allow");
  harness.unmount();
});

test("Integration 3: Member sets custom Steps & daily kcal burn target -> persists in SecureStore AND syncs kcal goal to backend", async () => {
  const sharedStorage = new Map([
    ["mobile-permissions-onboarding-v1-member-77", JSON.stringify({ completed: true })],
  ]);

  const harness = createFullSensorPermissionsHarness({
    initialStore: sharedStorage,
    userId: "member-77",
    os: "ios",
    initialOsPermissions: {
      motion: { granted: true, status: "granted", canAskAgain: true },
      notifications: { granted: true, status: "granted", canAskAgain: true },
      camera: { granted: true, status: "granted", canAskAgain: true },
    },
    existingGoals: [
      { goal_uuid: "goal-active-1", goal_name: "Daily Burn", status: "active", calories_goal: 300 },
    ],
  });

  harness.render();
  await flushMicrotasks(6);
  let { tree } = harness.render();

  // Open Set Goal editor
  const editBtn = collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Edit daily goal",
  )[0];
  editBtn.props.onPress();
  ({ tree } = harness.render());

  // Set custom Steps = 8500
  const stepsInput = collectNodes(
    tree,
    (n) => n.type === "TextInput" && n.props?.accessibilityLabel === "Custom Steps goal input",
  )[0];
  stepsInput.props.onChangeText("8500");
  ({ tree } = harness.render());
  collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Apply custom Steps goal",
  )[0].props.onPress();
  await flushMicrotasks();
  ({ tree } = harness.render());

  // Set custom Daily Calorie Burn = 450 kcal
  const kcalInput = collectNodes(
    tree,
    (n) => n.type === "TextInput" && n.props?.accessibilityLabel === "Custom daily calorie burn input",
  )[0];
  kcalInput.props.onChangeText("450");
  ({ tree } = harness.render());
  collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Save custom calorie burn goal",
  )[0].props.onPress();
  await flushMicrotasks();
  ({ tree } = harness.render());

  // Verify backend goal update mutation synced calories_goal: 450
  assert.deepEqual(harness.counters.updatedGoals, [
    { goalUuid: "goal-active-1", payload: { calories_goal: 450 } },
  ]);

  // Verify SecureStore persisted both custom Steps (8500) and custom daily burn (450 kcal)
  const persisted = JSON.parse(sharedStorage.get("daily-goal-pref-member-77"));
  assert.equal(persisted.targets.steps, 8500);
  assert.equal(persisted.targets.caloriesKcal, 450);

  // Also test +50 kcal stepper -> 500 kcal
  collectNodes(
    tree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Increase daily calorie burn goal",
  )[0].props.onPress();
  await flushMicrotasks();
  ({ tree } = harness.render());
  assert.equal(harness.counters.updatedGoals.at(-1).payload.calories_goal, 500);
  assert.ok(collectText(tree).includes("0 / 500 kcal"));
  harness.unmount();
});

test("Integration 4: Dual-UI Isolation & 8-Color Palette Guard on PermissionsOnboardingModal and MemberDashboardScreen", () => {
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
  const files = [
    path.join(mobileDir, "components/PermissionsOnboardingModal.tsx"),
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
  ];

  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    assert.ok(!source.includes("expo-sensors"), `${path.basename(file)} must not import expo-sensors`);
    assert.ok(!source.includes("expo-notifications"), `${path.basename(file)} must not import expo-notifications`);
    assert.ok(!source.includes("expo-camera"), `${path.basename(file)} must not import expo-camera`);
    assert.ok(!source.includes("expo-secure-store"), `${path.basename(file)} must not import expo-secure-store`);
    assert.ok(!source.includes("@tanstack/react-query"), `${path.basename(file)} must not import react-query`);
    assert.ok(!source.includes("useMemo("), `${path.basename(file)} must avoid useMemo`);

    const hexMatches = source.match(/#[0-9A-Fa-f]{6}\b/g) || [];
    for (const hex of hexMatches) {
      assert.ok(allowedHex.has(hex.toUpperCase()), `Disallowed color ${hex} in ${path.basename(file)}`);
    }
  }
});
