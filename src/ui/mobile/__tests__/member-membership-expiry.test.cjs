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
        if (typeof cleanups[idx] === "function") cleanups[idx]();
        hooks[idx] = { deps };
        const maybeCleanup = effect();
        cleanups[idx] = typeof maybeCleanup === "function" ? maybeCleanup : null;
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
      for (const cleanup of cleanups) {
        if (typeof cleanup === "function") cleanup();
      }
      hooks.length = 0;
      cleanups.length = 0;
    },
  };
}

function createNativeMock({ os = "ios", width = 390, height = 844 } = {}) {
  const rn = {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    AppState: {
      currentState: "active",
      addEventListener: () => ({ remove() {} }),
    },
    Image: createHostComponent("Image"),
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
    useWindowDimensions: () => ({ width, height, fontScale: 1 }),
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

function loadMembershipExpiryUtil() {
  return compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), (id) => {
    throw new Error(`Unexpected require in membershipExpiry.ts: ${id}`);
  });
}

function loadMobileDashboardScreen({ reactRuntime, isDark = false, width = 390, height = 844 }) {
  const rn = createNativeMock({ os: "ios", width, height });
  const dailyGoalMod = compileModule(path.join(srcDir, "utils/dailyGoalMetrics.ts"), () => ({}));
  const expiryMod = loadMembershipExpiryUtil();
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    return {};
  });

  const screenMod = compileModule(
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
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
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
      if (id === "../../../../theme/AppThemeProvider") return { useAppTheme: () => ({ isDark }) };
      if (id === "../../../../utils/dailyGoalMetrics") return dailyGoalMod;
      if (id.includes("AppThemeProvider")) {
        const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false, colorScheme: "light" }) };
      }
      if (id.includes("theme/colors")) return compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
      if (id === "../../../../utils/membershipExpiry") return expiryMod;
      if (id === "../../components/AdaptiveGlassSurface") {
        return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      }
      if (id === "../../components/NativePressable") return { Pressable: createHostComponent("Pressable") };
      if (id === "../../components/PermissionsOnboardingModal") {
        return { PermissionsOnboardingModal: createHostComponent("PermissionsOnboardingModal") };
      }
      if (id === "../../theme/theme") return themeMod;
      if (id === "../../../web/pages/member/MemberDashboardScreen") {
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
      return {};
    },
  );

  return { MemberDashboardScreenView: screenMod.MemberDashboardScreenView, rn };
}

function loadWebDashboardScreen({ reactRuntime, width = 1280, height = 900 }) {
  const rn = createNativeMock({ os: "web", width, height });
  const expiryMod = loadMembershipExpiryUtil();

  const screenMod = compileModule(
    path.join(uiDir, "web/pages/member/MemberDashboardScreen.tsx"),
    (id) => {
      if (id === "react") return reactRuntime;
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
      if (id === "../../components/Screen") return { Screen: createHostComponent("Screen") };
      if (id === "../../../../assets/images") return { images: { workoutFloor: 1, gymDetail: 2 } };
      if (id.includes("AppThemeProvider")) {
        const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false, colorScheme: "light" }) };
      }
      if (id.includes("theme/colors")) return compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
      if (id === "../../../../utils/membershipExpiry") return expiryMod;
      return {};
    },
  );

  return { MemberDashboardScreenView: screenMod.MemberDashboardScreenView, rn };
}

// ---------------------------------------------------------------------------
// 1. Pure membershipExpiry.ts unit tests
// ---------------------------------------------------------------------------
test("1. membershipExpiry: active, 7-day reminder window (days 7..2), expires today (day 1), expired & unassigned", () => {
  const m = loadMembershipExpiryUtil();
  assert.equal(m.EXPIRY_REMINDER_WINDOW_DAYS, 7);

  // Active (> 7 days remaining)
  const active = m.computeMembershipExpirySummary({
    dashboard: {
      membership_plan_name: "Pro Annual",
      membership_status: "active",
      membership_expiry_date: "2026-12-31",
      days_remaining: 23,
    },
    todayIso: "2026-12-09",
  });
  assert.equal(active.status, "active");
  assert.equal(active.planName, "Pro Annual");
  assert.equal(active.formattedExpiryDate, "Dec 31, 2026");
  assert.equal(active.expiryLineText, "Expires on Dec 31, 2026");
  assert.equal(active.badgeLabel, "Active");
  assert.equal(active.isReminderWindow, false);
  assert.equal(active.reminderText, null);
  assert.equal(active.accentColor, "#34C759");

  // 7..2 days remaining -> expiring_soon with daily reminder indicator
  for (let daysLeft = 7; daysLeft >= 2; daysLeft -= 1) {
    const expiryDay = 9 + (daysLeft - 1);
    const expiryIso = `2026-12-${String(expiryDay).padStart(2, "0")}`;
    const res = m.computeMembershipExpirySummary({
      membership: {
        membership_plan_name: "Gold Monthly",
        status: "active",
        expiry_date: expiryIso,
        days_remaining: daysLeft,
      },
      todayIso: "2026-12-09",
    });
    assert.equal(res.status, "expiring_soon");
    assert.equal(res.daysRemaining, daysLeft);
    assert.equal(res.badgeLabel, `${daysLeft} days left`);
    assert.equal(res.isReminderWindow, true);
    assert.equal(res.reminderText, "Daily expiry reminders active");
    assert.equal(res.showRenewCta, true);
    assert.equal(res.accentColor, "#E91E63");
  }

  // Final day (1 day remaining -> Expires Today)
  const todayExp = m.computeMembershipExpirySummary({
    membership: {
      membership_plan_name: "Gold Monthly",
      status: "active",
      expiry_date: "2026-12-09",
      days_remaining: 1,
    },
    todayIso: "2026-12-09",
  });
  assert.equal(todayExp.status, "expires_today");
  assert.equal(todayExp.badgeLabel, "Expires Today");
  assert.equal(todayExp.isReminderWindow, true);
  assert.equal(todayExp.reminderText, "Daily expiry reminders active");
  assert.equal(todayExp.ctaLabel, "Renew Now");
  assert.equal(todayExp.accentColor, "#FF3B30");

  // Expired
  const expired = m.computeMembershipExpirySummary({
    membership: {
      membership_plan_name: "Gold Monthly",
      status: "expired",
      expiry_date: "2026-12-05",
      days_remaining: 0,
    },
    todayIso: "2026-12-09",
  });
  assert.equal(expired.status, "expired");
  assert.equal(expired.badgeLabel, "Expired");
  assert.equal(expired.expiryLineText, "Expired on Dec 5, 2026");
  assert.equal(expired.isReminderWindow, false);
  assert.equal(expired.showRenewCta, true);
  assert.equal(expired.accentColor, "#FF3B30");

  // Unassigned / empty
  const empty = m.computeMembershipExpirySummary({});
  assert.equal(empty.status, "unassigned");
  assert.equal(empty.planName, "No Active Plan");
  assert.equal(empty.badgeLabel, "No Plan");
  assert.equal(empty.accentColor, "#007AFF");
});

// ---------------------------------------------------------------------------
// 2. Mobile MemberDashboardScreenView UI placement & behavior tests
// ---------------------------------------------------------------------------
test("2. Mobile Summary: Membership Plan Expiry card renders directly BELOW Today's Schedule & opens MemberMembership", () => {
  const runner = createHookRunner();
  const { MemberDashboardScreenView } = loadMobileDashboardScreen({
    reactRuntime: runner.runtime,
    isDark: false,
  });

  const navCalls = [];
  const model = {
    kind: "view1",
    props: {
      memberName: "Mahesh Member",
      todayCalories: 240,
      caloriesTarget: 500,
      sensorSteps: 4500,
      workouts: [],
      classes: [],
      meals: [],
      trainer: { trainer_name: "Rohit Verma", specialization: "Strength" },
      profile: { member_name: "Mahesh Member", membership_plan_name: "Gold Monthly" },
      dashboard: {
        member_name: "Mahesh Member",
        membership_plan_name: "Gold Monthly",
        membership_status: "active",
        membership_expiry_date: "2026-12-15",
        days_remaining: 7,
      },
      membership: {
        membership_plan_name: "Gold Monthly",
        status: "active",
        expiry_date: "2026-12-15",
        days_remaining: 7,
      },
      unreadNotifications: [],
      formatNumber: (v) => new Intl.NumberFormat("en-US").format(v),
      refreshAll: () => {},
      navigateTo: (route) => navCalls.push(route),
    },
  };

  const tree = renderTree(runner.run(() => MemberDashboardScreenView({ model })));
  const texts = collectText(tree);

  const scheduleIdx = texts.indexOf("TODAY'S SCHEDULE");
  const membershipIdx = texts.indexOf("MEMBERSHIP PLAN");
  const trainerIdx = texts.findIndex((t) => t.includes("Rohit Verma"));

  assert.ok(scheduleIdx >= 0, "TODAY'S SCHEDULE must render");
  assert.ok(membershipIdx > scheduleIdx, "MEMBERSHIP PLAN expiry card must render BELOW TODAY'S SCHEDULE");
  assert.ok(trainerIdx > membershipIdx, "MEMBERSHIP PLAN expiry card should sit directly at bottom side of TODAY'S SCHEDULE above Trainer card");

  assert.ok(texts.includes("Gold Monthly"), "Plan name must render");
  assert.ok(texts.includes("Expires on Dec 15, 2026"), "Formatted expiry date must render");
  assert.ok(texts.includes("7 days left"), "7 days left badge must render");
  assert.ok(texts.includes("Daily expiry reminders active"), "Daily reminder indicator must render in 7-day window");
  assert.ok(texts.includes("Renew"), "Renew CTA pill must render when expiring soon");

  const cardBtn = collectNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Open Membership Plan Details",
  )[0];
  assert.ok(cardBtn, "Membership Plan card button should exist");
  cardBtn.props.onPress();
  assert.deepEqual(navCalls, ["MemberMembership"]);

  runner.unmount();
});

test("3. Mobile Summary: Active (>7d), Expires Today (1d), Expired states & Light/Dark 8-color compliance", () => {
  const states = [
    {
      label: "active",
      membership: { membership_plan_name: "Annual Plus", status: "active", expiry_date: "2027-06-01", days_remaining: 175 },
      expectBadge: "Active",
      expectDate: "Expires on Jun 1, 2027",
      expectReminder: false,
    },
    {
      label: "expires_today",
      membership: { membership_plan_name: "Monthly Basic", status: "active", expiry_date: "2026-12-09", days_remaining: 1 },
      expectBadge: "Expires Today",
      expectDate: "Expires on Dec 9, 2026",
      expectReminder: true,
    },
    {
      label: "expired",
      membership: { membership_plan_name: "Monthly Basic", status: "expired", expiry_date: "2026-12-01", days_remaining: 0 },
      expectBadge: "Expired",
      expectDate: "Expired on Dec 1, 2026",
      expectReminder: false,
    },
  ];

  for (const tc of states) {
    const runner = createHookRunner();
    const { MemberDashboardScreenView } = loadMobileDashboardScreen({
      reactRuntime: runner.runtime,
      isDark: tc.label === "expired",
    });
    const tree = renderTree(
      runner.run(() =>
        MemberDashboardScreenView({
          model: {
            kind: "view1",
            props: {
              memberName: "Asha",
              todayCalories: 0,
              caloriesTarget: 300,
              sensorSteps: 0,
              workouts: [],
              classes: [],
              meals: [],
              membership: tc.membership,
              unreadNotifications: [],
              formatNumber: (v) => String(v),
              navigateTo: () => {},
            },
          },
        }),
      ),
    );
    const texts = collectText(tree);
    assert.ok(texts.includes(tc.expectBadge), `${tc.label}: should render '${tc.expectBadge}'`);
    assert.ok(texts.includes(tc.expectDate), `${tc.label}: should render '${tc.expectDate}'`);
    assert.equal(
      texts.includes("Daily expiry reminders active"),
      tc.expectReminder,
      `${tc.label}: reminder indicator visibility mismatch`,
    );
    runner.unmount();
  }

  // Verify 8-color palette and Dual-UI isolation on mobile MemberDashboardScreen.tsx
  const source = fs.readFileSync(
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
    "utf8",
  );
  const allowedHex = new Set([
    "#F2F2F7", "#FFFFFF", "#000000", "#1C1C1E",
    "#E91E63", "#007AFF", "#34C759", "#FF3B30",
    "#FFF", "#000",
  ]);
  const foundHex = source.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  const disallowed = [...new Set(foundHex.map((h) => h.toUpperCase()).filter((h) => !allowedHex.has(h)))];
  assert.deepEqual(disallowed, [], `Off-palette hex colors found: ${disallowed.join(", ")}`);
  assert.equal(/\buseQuery\b|\buseMutation\b|\bapiClient\b/.test(source), false);
});

// ---------------------------------------------------------------------------
// 3. Web MemberDashboardScreenView UI test
// ---------------------------------------------------------------------------
test("4. Web Summary: Membership Plan Expiry block renders at bottom of Today's Schedule & navigates to MemberMembership", () => {
  const runner = createHookRunner();
  const { MemberDashboardScreenView } = loadWebDashboardScreen({
    reactRuntime: runner.runtime,
  });

  const navCalls = [];
  const model = {
    kind: "view1",
    props: {
      styles: {},
      isRefreshing: false,
      refreshAll: () => {},
      ui: { primary: "#E91E63", success: "#34C759", danger: "#FF3B30", warning: "#E91E63" },
      memberName: "Mahesh Member",
      navigateTo: (route) => navCalls.push(route),
      unreadNotifications: [],
      todayCalories: 320,
      caloriesTarget: 500,
      completedWorkouts: 2,
      workoutsTarget: 5,
      monthlyCalories: 1200,
      formatNumber: (v) => String(v),
      workouts: [],
      attendance: null,
      rewards: [],
      profile: { member_name: "Mahesh Member" },
      membership: {
        membership_plan_name: "Pro Quarterly",
        status: "active",
        expiry_date: "2026-12-14",
        days_remaining: 6,
      },
      classes: [],
      goals: [],
      scheduleItems: [],
      dashboard: {
        member_name: "Mahesh Member",
        membership_plan_name: "Pro Quarterly",
        membership_status: "active",
        membership_expiry_date: "2026-12-14",
        days_remaining: 6,
      },
      retrySync: () => {},
    },
  };

  const tree = renderTree(runner.run(() => MemberDashboardScreenView({ model })));
  const texts = collectText(tree);

  const schedIdx = texts.indexOf("Today's Schedule");
  const expiryIdx = texts.indexOf("MEMBERSHIP PLAN EXPIRY");
  assert.ok(schedIdx >= 0, "Web Today's Schedule must render");
  assert.ok(expiryIdx > schedIdx, "Web MEMBERSHIP PLAN EXPIRY must render after Today's Schedule");
  assert.ok(texts.includes("Pro Quarterly"), "Web expiry section should render plan name");
  assert.ok(
    texts.some((t) => t.includes("Expires on Dec 14, 2026")),
    "Web expiry section should render formatted expiry date",
  );
  assert.ok(texts.includes("6 days left"), "Web expiry badge should show 6 days left");
  assert.ok(texts.includes("Daily expiry reminders active"), "Web should show daily reminder indicator");

  const cardBtn = collectNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Open Membership Plan Details",
  )[0];
  assert.ok(cardBtn);
  cardBtn.props.onPress();
  assert.deepEqual(navCalls, ["MemberMembership"]);

  runner.unmount();
});

// ---------------------------------------------------------------------------
// 4. notificationDelivery.native.ts routing for membership_expiry push taps
// ---------------------------------------------------------------------------
test("5. notificationDelivery.native: tapping membership_expiry push opens MemberMembership directly", () => {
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
  runner.run(() => mod.useNotificationDelivery({ navigate: (s) => navigated.push(s) }, "user-1", 1));
  assert.ok(responseListener);

  responseListener({
    actionIdentifier: "expo.modules.notifications.actions.DEFAULT",
    notification: {
      request: {
        content: {
          data: {
            notificationId: "notif-exp-1",
            receiverId: "user-1",
            category: "membership_expiry",
            route: "MemberMembership",
          },
        },
      },
    },
  });

  assert.deepEqual(navigated, ["MemberMembership"]);
  runner.unmount();
});
