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

  function depsChanged(a, b) {
    if (!a || !b || a.length !== b.length) return true;
    for (let i = 0; i < a.length; i += 1) {
      if (!Object.is(a[i], b[i])) return true;
    }
    return false;
  }

  const runtime = {
    ...React,
    useState(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) hooks[idx] = typeof initial === "function" ? initial() : initial;
      return [
        hooks[idx],
        (u) => {
          hooks[idx] = typeof u === "function" ? u(hooks[idx]) : u;
        },
      ];
    },
    useRef(initial) {
      const idx = cursor++;
      if (!(idx in hooks)) hooks[idx] = { current: initial };
      return hooks[idx];
    },
    useMemo(factory, deps) {
      const idx = cursor++;
      if (!hooks[idx] || depsChanged(hooks[idx].deps, deps)) {
        hooks[idx] = { value: factory(), deps };
      }
      return hooks[idx].value;
    },
    useCallback(fn, deps) {
      const idx = cursor++;
      if (!hooks[idx] || depsChanged(hooks[idx].deps, deps)) {
        hooks[idx] = { fn, deps };
      }
      return hooks[idx].fn;
    },
    useEffect(effect, deps) {
      const idx = cursor++;
      if (!hooks[idx] || depsChanged(hooks[idx].deps, deps)) {
        if (typeof cleanups[idx] === "function") cleanups[idx]();
        hooks[idx] = { deps };
        const cleanup = effect();
        cleanups[idx] = typeof cleanup === "function" ? cleanup : null;
      }
    },
  };

  return {
    runtime,
    run(fn) {
      cursor = 0;
      return fn();
    },
    unmount() {
      for (const c of cleanups) if (typeof c === "function") c();
      hooks.length = 0;
      cleanups.length = 0;
    },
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

function renderTree(node) {
  if (node == null || typeof node === "boolean") return null;
  if (typeof node === "string" || typeof node === "number") return node;
  if (Array.isArray(node)) return node.map(renderTree);
  if (typeof node.type === "function") return renderTree(node.type(node.props || {}));
  const props = node.props ? { ...node.props } : {};
  if (props.children !== undefined) props.children = renderTree(props.children);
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

function createRnMock(os = "ios") {
  const rn = {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    AppState: { currentState: "active", addEventListener: () => ({ remove: () => {} }) },
    Image: createHostComponent("Image"),
    Modal: createHostComponent("Modal"),
    Platform: { OS: os, Version: "26.0", select: (o) => o[os] ?? o.default },
    Pressable: createHostComponent("Pressable"),
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      flatten: (v) =>
        Array.isArray(v)
          ? Object.assign({}, ...v.filter(Boolean).map((x) => rn.StyleSheet.flatten(x)))
          : v || {},
    },
    Switch: createHostComponent("Switch"),
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width: 390, height: 844 }),
  };
  return rn;
}

function loadMobileTheme(rn) {
  const colors = compileModule(path.join(srcDir, "theme/colors.ts"), (id) =>
    id === "react-native" ? rn : require(id),
  );
  return compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.endsWith("theme/colors")) return colors;
    return require(id);
  });
}

// ============================================================================
// 1. Sensor Capability Detection & GPS Haversine Filtering
// ============================================================================

test("E2E 1: detectSensorCapabilities reports web as synced-only and rejects GPS jitter/teleport spikes", async () => {
  const rnWeb = createRnMock("web");
  const webSensors = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rnWeb;
    if (id === "expo-constants") return { appOwnership: null };
    if (id === "expo-intent-launcher") return { startActivityAsync: async () => ({}) };
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => true },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });

  const webCaps = await webSensors.detectSensorCapabilities();
  assert.equal(webCaps.platform, "web");
  assert.equal(webCaps.pedometerAvailable, false, "Web must NEVER pretend to have hardware pedometer");
  assert.equal(webCaps.healthPlatformAvailable, false);

  // GPS Haversine validation: valid ~111m walk segment accepted; low-accuracy (>45m) & 100km teleport spike rejected!
  const pts = [
    { latitude: 18.5204, longitude: 73.8567, timestampMs: 1000, accuracyMeters: 10 },
    { latitude: 18.5214, longitude: 73.8567, timestampMs: 61000, accuracyMeters: 12 }, // ~111m in 60s = 1.85 m/s (valid walk)
    { latitude: 19.5214, longitude: 73.8567, timestampMs: 65000, accuracyMeters: 8 },  // ~111km in 4s (teleport spike -> rejected!)
    { latitude: 18.5224, longitude: 73.8567, timestampMs: 121000, accuracyMeters: 80 }, // bad accuracy 80m -> rejected!
    { latitude: 18.5224, longitude: 73.8567, timestampMs: 122000, accuracyMeters: 9 },  // ~111m in 61s (valid walk)
  ];
  const distKm = webSensors.calculateFilteredGpsDistanceKm(pts, "walking");
  assert.ok(distKm > 0.21 && distKm < 0.24, `Expected ~0.222 km after filtering spikes, got ${distKm}`);
});

// ============================================================================
// 2. Personalized Stride, Activity-Specific METs & Separate Resting BMR
// ============================================================================

test("E2E 2: dailyGoalMetrics uses personalized stride, MET active energy by activity type, and separates resting BMR", () => {
  const m = compileModule(path.join(srcDir, "utils/dailyGoalMetrics.ts"), (id) => require(id));

  // Stride scales with height
  assert.equal(m.resolveStrideLengthMeters(null), 0.75);
  assert.equal(m.resolveStrideLengthMeters(180, "male"), 0.747);
  assert.equal(m.resolveStrideLengthMeters(160, "female"), 0.6608);

  // Different activities burn different net active calories at the same duration & weight
  const walkCal = m.estimateSessionActiveCalories({
    activityType: "walking",
    intensity: "moderate",
    durationMinutes: 30,
    weightKg: 75,
  });
  const runCal = m.estimateSessionActiveCalories({
    activityType: "running",
    intensity: "moderate",
    durationMinutes: 30,
    weightKg: 75,
    distanceKm: 5.0,
  });
  const cycleCal = m.estimateSessionActiveCalories({
    activityType: "cycling",
    intensity: "moderate",
    durationMinutes: 30,
    weightKg: 75,
  });
  assert.ok(runCal > cycleCal && cycleCal > walkCal, `Expected run (${runCal}) > cycle (${cycleCal}) > walk (${walkCal})`);

  // Separate resting BMR never inflates activeCalories
  const bmr = m.estimateRestingCaloriesDay({ weightKg: 75, heightCm: 178, gender: "male", ageYears: 28 });
  assert.ok(bmr >= 1650 && bmr <= 1850, `Expected realistic Mifflin-St Jeor BMR, got ${bmr}`);

  const summary = m.computeDailyGoalSummary({ sensorSteps: 0, weightKg: 75, heightCm: 178 }, "steps");
  assert.equal(summary.activeCalories, 0, "Zero movement must produce 0 active kcal");
  assert.ok(summary.restingCaloriesEstimated >= 1650, "Resting BMR stays completely separate");
});

// ============================================================================
// 3. External Permission Revocation & Activity Notification Deduplication
// ============================================================================

test("E2E 3: detectExternalRevocations catches granted->denied and activityNotifications enforces permission, quiet hours & dedup", () => {
  const perms = compileModule(path.join(srcDir, "utils/mobilePermissions.ts"), (id) => require(id));
  const revoked = perms.detectExternalRevocations(
    { motion: "granted", location: "granted", notifications: "granted", camera: "undetermined" },
    { motion: "denied", location: "granted", notifications: "denied", camera: "undetermined" },
  );
  assert.deepEqual(revoked, ["motion", "notifications"]);

  const notif = compileModule(path.join(srcDir, "services/activityNotifications.ts"), (id) => require(id));
  const prefs = { ...notif.DEFAULT_ACTIVITY_NOTIFICATION_PREFS, inactivity_reminder: false };
  const sent = new Set(["step_goal:2026-11-23"]);

  // Blocked without OS permission
  assert.equal(
    notif.shouldDeliverActivityNotification({
      osPermissionGranted: false,
      category: "step_goal_achieved",
      preferences: prefs,
      eventKey: "step_goal:2026-11-24",
      sentEventKeys: sent,
      nowMinutesOfDay: 14 * 60,
    }),
    false,
  );
  // Blocked when category disabled
  assert.equal(
    notif.shouldDeliverActivityNotification({
      osPermissionGranted: true,
      category: "inactivity_reminder",
      preferences: prefs,
      eventKey: "inactivity:2026-11-24",
      sentEventKeys: sent,
      nowMinutesOfDay: 14 * 60,
    }),
    false,
  );
  // Blocked during quiet hours (22:00 - 07:00)
  assert.equal(
    notif.shouldDeliverActivityNotification({
      osPermissionGranted: true,
      category: "step_goal_achieved",
      preferences: prefs,
      eventKey: "step_goal:2026-11-24",
      sentEventKeys: sent,
      nowMinutesOfDay: 23 * 60,
    }),
    false,
  );
  // Blocked when duplicate eventKey already delivered
  assert.equal(
    notif.shouldDeliverActivityNotification({
      osPermissionGranted: true,
      category: "step_goal_achieved",
      preferences: prefs,
      eventKey: "step_goal:2026-11-23",
      sentEventKeys: sent,
      nowMinutesOfDay: 14 * 60,
    }),
    false,
  );
  // Allowed when permitted, enabled, outside quiet hours, and not yet sent
  assert.equal(
    notif.shouldDeliverActivityNotification({
      osPermissionGranted: true,
      category: "step_goal_achieved",
      preferences: prefs,
      eventKey: "step_goal:2026-11-24",
      sentEventKeys: sent,
      nowMinutesOfDay: 14 * 60,
    }),
    true,
  );
});

// ============================================================================
// 4. Web Dashboard Displays Synced Activity Only — ZERO Mock Data Leaks
// ============================================================================

test("E2E 4: Web MemberDashboardScreenView shows synchronized activity records with zero mock names/workouts and no fake sensor button", () => {
  const hooks = createHookRunner();
  const rn = createRnMock("web");
  const webDashModule = compileModule(
    path.join(srcDir, "ui/web/pages/member/MemberDashboardScreen.tsx"),
    (id) => {
      if (id === "react") return hooks.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHostComponent("Svg"),
          Circle: createHostComponent("Circle"),
          Defs: createHostComponent("Defs"),
          LinearGradient: createHostComponent("LinearGradient"),
          Path: createHostComponent("Path"),
          Stop: createHostComponent("Stop"),
        };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.endsWith("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.endsWith("assets/images")) return { images: { strengthCategory: 1, groupTraining: 2, high56: 3 } };
      if (id.endsWith("AppThemeProvider")) {
        const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false, colorScheme: "light" }) };
      }
      if (id.endsWith("theme/colors")) return compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
      if (id.endsWith("membershipExpiry")) return compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), () => ({}));
      throw new Error(`Unexpected import in web dashboard: ${id}`);
    },
  );

  const tree = renderTree(
    hooks.run(() =>
      webDashModule.MemberDashboardScreenView({
        model: {
          kind: "view1",
          props: {
            styles: {},
            isRefreshing: false,
            refreshAll: () => {},
            ui: {},
            memberName: "Sneha Patil",
            navigateTo: () => {},
            unreadNotifications: [],
            dailyActivity: {
              steps: 6400,
              distance_km: 4.8,
              distance_is_measured: true,
              distance_source: "health_connect",
              hourly_steps: [6400, ...Array(23).fill(0)],
              calories_completed: 185,
              calories_target: 400,
              source: "health_connect",
            },
            activityGoals: { steps_goal: 9000, distance_goal_km: 6.0, calories_goal: 400, active_minutes_goal: 45 },
            streaks: { current_streak_days: 4, longest_streak_days: 9, best_steps_day: 11200, best_distance_km: 8.4, best_calories_day: 360 },
            weeklySummary: { total_steps: 28000, total_distance_km: 21.0, total_active_calories: 920 },
            todayCalories: 185,
            caloriesTarget: 400,
            completedWorkouts: 0,
            workoutsTarget: 0,
            monthlyCalories: 920,
            formatNumber: (n) => new Intl.NumberFormat("en-US").format(n),
            workouts: [],
            attendance: { monthly_attendance_count: 0, history: [] },
            rewards: [],
            profile: { member_name: "Sneha Patil", weight: 65 },
            classes: [],
            goals: [],
            todayWorkout: null,
            todayMeal: null,
            upcomingClass: null,
            workoutDone: false,
            activityHistory: [],
            scheduleItems: [],
            dashboard: { member_name: "Sneha Patil" },
            lastSyncedAt: "2026-11-23T10:30:00Z",
          },
        },
      }),
    ),
  );

  const text = collectText(tree);
  assert.ok(text.includes("6,400"), "Should show synced backend steps");
  assert.ok(text.includes("Goal: 9,000"), "Should use personalized steps goal instead of hardcoded 10,000");
  assert.ok(text.includes("Synced from Health Connect"), "Should show real synced mobile source");
  assert.ok(text.includes("Measured (health_connect)"), "Should distinguish measured distance");
  assert.ok(text.includes("4-Day Streak"), "Should show real computed streak");
  assert.ok(text.includes("Edit Goals"), "Should show Edit Goals button instead of fake Enable Sensor");
  assert.ok(!text.includes("Enable Sensor"), "Web MUST NOT pretend to enable mobile hardware sensors");
  assert.ok(!text.includes("Rohit Sharma"), "Must NOT leak hardcoded fake trainer Rohit Sharma");
  assert.ok(!text.includes("Back Workout - Hypertrophy Phase"), "Must NOT leak fake workout");
  assert.ok(!text.includes("30-Day Streak"), "Must NOT leak fake 30-Day Streak");
  assert.ok(!text.includes("Strength Master"), "Must NOT leak fake Strength Master badge");
});

// ============================================================================
// 5. Member Settings Health & Activity Section E2E
// ============================================================================

test("E2E 5: MemberSettingsView Health & Activity tab saves daily/weekly goals, updates notification categories, syncs, disconnects, and deletes history", () => {
  const hooks = createHookRunner();
  const rn = createRnMock("ios");
  const mobileTheme = loadMobileTheme(rn);
  const notifModule = compileModule(path.join(srcDir, "services/activityNotifications.ts"), (id) => require(id));

  const settingsMod = compileModule(
    path.join(mobileDir, "screens/member/MemberSettingsView.tsx"),
    (id) => {
      if (id === "react") return hooks.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return { SafeAreaView: createHostComponent("SafeAreaView"), useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
      if (id.endsWith("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      if (id.endsWith("NativePressable")) return { Pressable: createHostComponent("Pressable") };
      if (id.endsWith("theme/theme")) return mobileTheme;
      if (id.endsWith("api/client")) return { getApiErrorMessage: (e) => String(e) };
      if (id.endsWith("validation/auth")) return { changePasswordSchema: { safeParse: (d) => ({ success: true, data: d }) } };
      if (id.endsWith("logoutConfirmation")) return { requestLogoutConfirmation: (fn) => fn() };
      if (id.endsWith("activityNotifications")) return notifModule;
      throw new Error(`Unexpected import in MemberSettingsView: ${id}`);
    },
  );

  const savedGoals = [];
  const notifUpdates = [];
  const disconnected = [];
  let manualSyncCalls = 0;
  let deleteHistoryCalls = 0;

  const model = {
    kind: "view1",
    props: {
      user: { full_name: "Aarav Sharma", email: "aarav@pulsefit.io", gym_name: "PulseFit" },
      profile: { member_name: "Aarav Sharma", email: "aarav@pulsefit.io", gym_name: "PulseFit" },
      oldPassword: "",
      setOldPassword: () => {},
      newPassword: "",
      setNewPassword: () => {},
      changePassword: { isPending: false },
      submitPassword: () => {},
      notifications: true,
      setNotifications: () => {},
      privacy: true,
      setPrivacy: () => {},
      appleWatchSync: true,
      setAppleWatchSync: () => {},
      faceIdAuth: true,
      setFaceIdAuth: () => {},
      isDark: false,
      setColorScheme: () => {},
      navigation: { canGoBack: () => true, goBack: () => {} },
      logout: { isPending: false, mutate: () => {} },
      healthSettings: {
        goals: { steps_goal: 10000, distance_goal_km: 5, calories_goal: 300, active_minutes_goal: 30, weekly_active_days_goal: 5, weekly_steps_goal: 70000 },
        background_sync_enabled: true,
        share_activity_with_trainer: false,
        data_sources: [{ source_id: "health_kit", connected: true, permission_status: "granted" }],
        notification_preferences: notifModule.DEFAULT_ACTIVITY_NOTIFICATION_PREFS,
      },
      permissionStatuses: { motion: "granted", health: "granted", location: "undetermined", backgroundLocation: "unavailable" },
      saveGoals: (p) => savedGoals.push(p),
      updateNotificationCategory: (p) => notifUpdates.push(p),
      disconnectActivitySource: { mutate: (id) => disconnected.push(id) },
      deleteActivityHistory: { mutate: () => { deleteHistoryCalls += 1; } },
      triggerManualSync: async () => { manualSyncCalls += 1; },
    },
  };

  const render = () => renderTree(hooks.run(() => settingsMod.MemberSettingsView({ model })));
  let tree = render();

  // Switch to Health & Activity tab
  const healthTab = collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Health & Activity")[0];
  assert.ok(healthTab, "Health & Activity tab must exist in MemberSettingsView");
  healthTab.props.onPress();
  tree = render();

  const text = collectText(tree);
  assert.ok(text.includes("DAILY & WEEKLY ACTIVITY GOALS"));
  assert.ok(text.includes("CONNECTED FITNESS SERVICES & PERMISSIONS"));
  assert.ok(text.includes("FITNESS NOTIFICATION PREFERENCES"));
  assert.ok(text.includes("HEALTH DATA PRIVACY & CONTROLS"));

  // Save goals
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Save Daily and Weekly Goals")[0].props.onPress();
  assert.equal(savedGoals.length, 1);
  assert.equal(savedGoals[0].steps_goal, 10000);

  // Toggle Inactivity Reminders notification category
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Inactivity Reminders")[0].props.onPress();
  assert.deepEqual(notifUpdates, [{ inactivity_reminder: true }]);

  // Trigger manual sync
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Manual Sync Activity")[0].props.onPress();
  assert.equal(manualSyncCalls, 1);

  // Disconnect Apple Health source
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Disconnect health_kit")[0].props.onPress();
  assert.deepEqual(disconnected, ["health_kit"]);

  // 2-step Delete Activity History
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Delete Activity History")[0].props.onPress();
  tree = render();
  assert.equal(deleteHistoryCalls, 0, "First tap must ask confirmation before deleting history");
  collectNodes(tree, (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Confirm Delete Activity History")[0].props.onPress();
  assert.equal(deleteHistoryCalls, 1, "Second tap confirms permanent deletion");
});

// ============================================================================
// 6. Dual-UI Isolation & 8-Color Palette Check on All Mobile UI Files
// ============================================================================

test("E2E 6: Dual-UI Isolation & 8-Color Palette hold across MemberSettingsView, PermissionsOnboardingModal, and MemberDashboardScreen", () => {
  const allowedHex = new Set(["#F2F2F7", "#FFFFFF", "#000000", "#1C1C1E", "#E91E63", "#007AFF", "#34C759", "#FF3B30"]);
  const targets = [
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
    path.join(mobileDir, "screens/member/MemberSettingsView.tsx"),
    path.join(mobileDir, "components/PermissionsOnboardingModal.tsx"),
  ];
  for (const file of targets) {
    const src = fs.readFileSync(file, "utf8");
    assert.ok(!src.includes("expo-sensors"), `${path.basename(file)} must not import expo-sensors`);
    assert.ok(!src.includes("expo-secure-store"), `${path.basename(file)} must not import expo-secure-store`);
    assert.ok(!src.includes("@tanstack/react-query"), `${path.basename(file)} must not import react-query`);
    assert.ok(!src.includes("useMemo("), `${path.basename(file)} must avoid useMemo`);
    const hexes = src.match(/#[0-9A-Fa-f]{6}\b/g) || [];
    for (const h of hexes) {
      assert.ok(allowedHex.has(h.toUpperCase()), `Off-palette hex ${h} in ${path.basename(file)}`);
    }
  }
});
