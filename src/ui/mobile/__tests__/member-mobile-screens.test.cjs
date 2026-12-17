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

const nativeMock = {
  ActivityIndicator: createHostComponent("ActivityIndicator"),
  Animated: {
    Value: function (v) {
      this.value = v;
      this.interpolate = () => 24;
      this.setValue = (val) => {
        this.value = val;
      };
    },
    timing: () => ({ start: (fn) => fn?.({ finished: true }), stop: () => {} }),
    sequence: () => ({ start: (fn) => fn?.({ finished: true }), stop: () => {} }),
    loop: () => ({ start: (fn) => fn?.({ finished: true }), stop: () => {} }),
    View: createHostComponent("AnimatedView"),
  },
  Easing: {
    inOut: () => () => {},
    ease: () => {},
  },
  Image: createHostComponent("Image"),
  Keyboard: { dismiss: () => {} },
  Modal: createHostComponent("Modal"),
  PanResponder: {
    create: (config) => ({
      panHandlers: {
        _panConfig: config,
      },
    }),
  },
  Platform: { OS: "ios", select: (obj) => obj.ios ?? obj.default },
  Pressable: createHostComponent("Pressable"),
  RefreshControl: createHostComponent("RefreshControl"),
  ScrollView: createHostComponent("ScrollView"),
  StyleSheet: {
    create: (styles) => styles,
    flatten: (val) =>
      Array.isArray(val)
        ? Object.assign({}, ...val.filter(Boolean).map((v) => nativeMock.StyleSheet.flatten(v)))
        : val || {},
  },
  Text: createHostComponent("Text"),
  TextInput: createHostComponent("TextInput"),
  View: createHostComponent("View"),
  useWindowDimensions: () => ({ width: 390, height: 844 }),
};

function compileTsxFile(filePath, customMocks = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
    },
  }).outputText;

  const mod = { exports: {} };
  const requireMock = (id) => {
    if (id in customMocks) return customMocks[id];
    if (id === "react") return React;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return nativeMock;
    if (id === "react-native-safe-area-context") {
      return {
        SafeAreaView: createHostComponent("SafeAreaView"),
        useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
      };
    }
    if (id.endsWith("theme/theme")) {
      return compileTsxFile(path.join(mobileDir, "theme/theme.ts"));
    }
    if (id.endsWith("utils/mealFoodVisuals")) {
      return compileTsxFile(path.join(srcDir, "utils/mealFoodVisuals.ts"));
    }
    if (id.endsWith("components/FoodIcon")) {
      return { FoodIcon: createHostComponent("FoodIcon") };
    }
    if (id.endsWith("icons/PulseSvgIcons")) {
      return {
        FlameSvg: createHostComponent("FlameSvg"),
        DumbbellSvg: createHostComponent("DumbbellSvg"),
      };
    }
    if (id === "@expo/vector-icons") {
      return { Ionicons: createHostComponent("Ionicons") };
    }
    if (id === "expo-camera") {
      return {
        CameraView: createHostComponent("CameraView"),
        useCameraPermissions: () => [{ granted: true }, async () => ({ granted: true })],
      };
    }
    if (id === "react-native-qrcode-svg") {
      return {
        __esModule: true,
        default: createHostComponent("QRCode"),
      };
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
        G: createHostComponent("G"),
      };
    }
    if (id.endsWith("NativePressable")) {
      return { Pressable: createHostComponent("Pressable") };
    }
    if (id.endsWith("NoticeBanner")) {
      return { NoticeBanner: createHostComponent("NoticeBanner") };
    }
    if (id.endsWith("PrimaryButton")) {
      return {
        PrimaryButton: (props) =>
          React.createElement("Pressable", {
            accessibilityRole: "button",
            accessibilityLabel: props.title,
            onPress: props.onPress,
            disabled: props.loading,
          }, React.createElement("Text", null, props.title)),
      };
    }
    if (id.endsWith("formValidation")) {
      return {
        positiveNumberError: (val, label) => {
          if (!val || !String(val).trim()) return undefined;
          const n = Number(val);
          return Number.isFinite(n) && n > 0 ? undefined : `${label} must be positive`;
        },
      };
    }
    if (id.endsWith("api/client")) {
      return {
        getApiErrorMessage: (err) => (err && err.message ? err.message : String(err || "Error")),
      };
    }
    if (id.includes("web/pages/member/")) {
      return {
        ButtonView: createHostComponent("ButtonView"),
        MetricView: createHostComponent("MetricView"),
        WorkoutCardView: createHostComponent("WorkoutCardView"),
        StateView: createHostComponent("StateView"),
        StatCardView: createHostComponent("StatCardView"),
        ActionCardView: createHostComponent("ActionCardView"),
        HistoryRowView: createHostComponent("HistoryRowView"),
      };
    }
    if (id.includes("validation/auth")) {
      return {
        changePasswordSchema: {
          safeParse: (data) => ({ success: true, data }),
        },
      };
    }
    if (id.includes("logoutConfirmation")) {
      return {
        requestLogoutConfirmation: (fn) => fn?.(),
      };
    }
    return {};
  };

  const sandbox = {
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console,
    URLSearchParams,
    Date,
    Intl,
    Math,
    String,
    Number,
    Boolean,
    Array,
    Object,
    JSON,
    Error,
    RegExp,
  };

  vm.runInNewContext(
    `(function(require,module,exports){${js}\n})`,
    sandbox,
  )(requireMock, mod, mod.exports);
  return mod.exports;
}

/**
 * Simple recursive tree walker that executes functional components (with basic useState/useEffect support)
 * so we can inspect rendered text and trigger Pressable onPress callbacks without external test renderer issues.
 */
function createTestHarness(Component, initialProps) {
  const states = [];
  const refs = [];
  let stateCursor = 0;
  let refCursor = 0;

  const origUseState = React.useState;
  const origUseEffect = React.useEffect;
  const origUseRef = React.useRef;
  const origUseMemo = React.useMemo;
  const origUseCallback = React.useCallback;

  function renderTree(currentProps = initialProps) {
    stateCursor = 0;
    refCursor = 0;
    const mockedReact = Object.create(React);
    mockedReact.useState = (init) => {
      const idx = stateCursor++;
      if (!(idx in states)) {
        states[idx] = typeof init === "function" ? init() : init;
      }
      const setState = (updater) => {
        states[idx] = typeof updater === "function" ? updater(states[idx]) : updater;
      };
      return [states[idx], setState];
    };
    mockedReact.useRef = (init) => {
      const idx = refCursor++;
      if (!(idx in refs)) {
        refs[idx] = { current: init };
      }
      return refs[idx];
    };
    mockedReact.useEffect = (fn) => {
      // Run effects synchronously once on initial render if needed
    };

    // Temporarily patch React hooks during synchronous render
    React.useState = mockedReact.useState;
    React.useRef = mockedReact.useRef;
    React.useEffect = mockedReact.useEffect;
    React.useMemo = (fn) => fn();
    React.useCallback = (fn) => fn;
    try {
      const rootEl = Component(currentProps);
      return expandElement(rootEl);
    } finally {
      React.useState = origUseState;
      React.useRef = origUseRef;
      React.useEffect = origUseEffect;
      React.useMemo = origUseMemo;
      React.useCallback = origUseCallback;
    }
  }

  function expandElement(node) {
    if (node == null || typeof node === "boolean") return null;
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(expandElement).filter((n) => n !== null);
    if (typeof node === "object" && node.type) {
      if (typeof node.type === "function") {
        return expandElement(node.type(node.props || {}));
      }
      const children = expandElement(node.props?.children);
      return {
        type: String(node.type),
        props: node.props || {},
        children: Array.isArray(children) ? children : children != null ? [children] : [],
      };
    }
    return null;
  }

  function collectText(tree) {
    if (tree == null) return "";
    if (typeof tree === "string") return tree;
    if (Array.isArray(tree)) return tree.map(collectText).join(" ");
    return (tree.children || []).map(collectText).join(" ");
  }

  function findNodes(tree, predicate, acc = []) {
    if (!tree) return acc;
    if (Array.isArray(tree)) {
      for (const item of tree) findNodes(item, predicate, acc);
      return acc;
    }
    if (typeof tree === "object") {
      if (predicate(tree)) acc.push(tree);
      for (const child of tree.children || []) findNodes(child, predicate, acc);
    }
    return acc;
  }

  return { renderTree, collectText, findNodes };
}

test("1. Dual-UI Isolation: Mobile Member screens contain zero direct useQuery, useMutation, or apiClient calls", () => {
  const memberMobileFiles = [
    "screens/member/MemberDashboardScreen.tsx",
    "screens/member/MemberWorkoutScreen.tsx",
    "screens/member/MemberMealPlanScreen.tsx",
    "screens/member/MemberAttendanceScreen.tsx",
    "screens/member/MemberProfileScreen.tsx",
    "navigation/RootNavigator.tsx",
  ];

  for (const relPath of memberMobileFiles) {
    const fullPath = path.join(mobileDir, relPath);
    const content = fs.readFileSync(fullPath, "utf8");
    const sf = ts.createSourceFile(fullPath, content, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

    for (const stmt of sf.statements) {
      if (!ts.isImportDeclaration(stmt)) continue;
      const spec = stmt.moduleSpecifier.text;
      assert.ok(
        !spec.includes("@tanstack/react-query"),
        `${relPath} must not import @tanstack/react-query`,
      );
      assert.ok(
        !spec.includes("hooks/useMember"),
        `${relPath} must not import hooks/useMember directly`,
      );
    }
  }
});

test("2. Shared Controllers wire all required backend queries and mutations into model.props", () => {
  const controllerChecks = [
    {
      file: path.join(srcDir, "screens/member/MemberDashboardScreen.tsx"),
      requiredTokens: [
        "useMemberDashboard",
        "useMemberActivity",
        "useMemberWorkouts",
        "useMemberClasses",
        "useMemberTrainer",
        "useMemberProfile",
        "useMemberNotifications",
        "refreshAll",
      ],
    },
    {
      file: path.join(srcDir, "screens/member/MemberWorkoutScreen.tsx"),
      requiredTokens: [
        "useMemberWorkouts",
        "useMemberClasses",
        "useBookClass",
        "useCancelClass",
        "useCompleteWorkout",
        "useMemberProfile",
        "useMemberNotifications",
        "useMemberTrainer",
      ],
    },
    {
      file: path.join(srcDir, "screens/member/MemberFeatureScreens.tsx"),
      requiredTokens: [
        "useMemberMeals",
        "useCompleteMeal",
        "useCreateMemberMealPlan",
        "useMemberProfile",
        "useMemberNotifications",
        "useMemberAttendance",
        "useCheckInMember",
        "useCheckOutMember",
      ],
    },
    {
      file: path.join(srcDir, "screens/member/MemberAttendanceScreen.tsx"),
      requiredTokens: [
        "useMemberAttendance",
        "useMemberProfile",
        "useMemberMembership",
        "useMemberNotifications",
        "useCheckInMember",
        "useCheckOutMember",
        "showQr",
      ],
    },
    {
      file: path.join(srcDir, "screens/member/MemberProfileScreen.tsx"),
      requiredTokens: [
        "useMemberProfile",
        "useMemberMembership",
        "useMemberProgress",
        "useMemberGoals",
        "useMemberRewards",
        "useMemberTrainer",
        "useTrainerFeedback",
        "useUpdateMemberProfile",
      ],
    },
  ];

  for (const check of controllerChecks) {
    const content = fs.readFileSync(check.file, "utf8");
    for (const token of check.requiredTokens) {
      assert.ok(
        content.includes(token),
        `Expected ${path.basename(check.file)} to include backend integration token: ${token}`,
      );
    }
  }
});

test("3. Tab 1 — Summary (MemberDashboardScreenView) renders real backend metrics and triggers refresh & navigation", () => {
  const { MemberDashboardScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
  );

  let refreshCalled = 0;
  const navCalls = [];

  const model = {
    kind: "view1",
    props: {
      memberName: "Sakshi Sharma",
      todayCalories: 410,
      caloriesTarget: 500,
      sensorSteps: 8750,
      dailyActivity: {
        active_hours_completed: 10,
        active_hours_target: 12,
      },
      workouts: [
        {
          workout_plan_uuid: "wp-101",
          workout_plan_name: "Upper Body Power",
          trainer_name: "Coach Vikram",
          completion_status: "completed",
          completed_workouts: 3,
        },
      ],
      todayWorkout: {
        workout_plan_uuid: "wp-101",
        workout_plan_name: "Upper Body Power",
        trainer_name: "Coach Vikram",
        completion_status: "completed",
        today_workout: {
          duration_minutes: 42,
        },
      },
      workoutDone: true,
      classes: [],
      trainer: {
        trainer_uuid: "tr-1",
        trainer_name: "Vikram Desai",
        specialization: "Strength & Conditioning",
      },
      profile: {
        member_name: "Sakshi Sharma",
      },
      unreadNotifications: [{ notification_uuid: "n-1" }],
      formatNumber: (v) => new Intl.NumberFormat("en-US").format(v),
      refreshAll: () => {
        refreshCalled += 1;
      },
      navigateTo: (route) => navCalls.push({ route }),
    },
  };

  const harness = createTestHarness(MemberDashboardScreenView, { model });
  const tree = harness.renderTree();
  const text = harness.collectText(tree);

  // Verify real backend values are rendered and removed header/celebrate items stay hidden
  assert.ok(!text.includes("Summary"), "Summary heading below date should be removed");
  assert.ok(!text.includes("Re-animate"), "Re-animate button should be removed");
  assert.ok(!text.includes("Celebrate"), "Celebrate button should be removed");
  assert.ok(text.includes("410"), "Should render real Move calories (410)");
  assert.ok(text.includes("8,750"), "Should render real sensorSteps (8,750)");
  assert.ok(text.includes("Upper Body Power"), "Should render real workout name");
  assert.ok(text.includes("Vikram Desai"), "Should render real trainer name");
  assert.ok(text.includes("SS"), "Should render member initials SS for Sakshi Sharma");
  assert.ok(text.includes("DAILY ACTIVITY"), "Should render DAILY ACTIVITY header kicker");
  const logoImage = harness.findNodes(
    tree,
    (n) => n.type === "Image" && n.props?.accessibilityLabel === "PulseFit logo",
  )[0];
  assert.ok(logoImage, "Should render PulseFit logo Image in top-left header");

  // Trigger pull-to-refresh -> should call refreshAll()
  const scrollView = harness.findNodes(tree, (n) => n.type === "ScrollView")[0];
  assert.ok(scrollView?.props?.refreshControl?.props?.onRefresh, "Pull-to-refresh should be wired");
  scrollView.props.refreshControl.props.onRefresh();
  assert.equal(refreshCalled, 1, "Pull-to-refresh should call refreshAll()");

  // Trigger Quick Action buttons -> should navigate to backend-connected screens
  const logWeightBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Log Weight",
  )[0];
  assert.ok(logWeightBtn, "Log Weight quick action should exist");
  logWeightBtn.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberProgress");
});

test("4. Tab 2 — Workouts & Gym Classes (MemberWorkoutScreenView) renders real plans/classes and calls bookClass/cancelClass mutations", () => {
  const { MemberWorkoutScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
  );

  const bookedUuids = [];
  const cancelledUuids = [];
  const navCalls = [];

  const model = {
    kind: "view1",
    props: {
      completed: 6,
      consistency: 82,
      calories: 1450,
      duration: 195,
      workouts: [
        {
          workout_plan_uuid: "wp-back-1",
          workout_plan_name: "Deadlift Hypertrophy",
          goal: "Posterior Chain",
          level: "Level 2",
          trainer_name: "Coach Rohit",
          completion_status: "pending",
          today_workout: {
            duration_minutes: 52,
            exercises: [
              { name: "Romanian Deadlift", sets: 4, reps: 10 },
              { name: "Weighted Pull-Ups", sets: 3, reps: 8 },
            ],
          },
        },
      ],
      classes: [
        {
          class_uuid: "cls-hiit-1",
          class_name: "Metabolic HIIT Blast",
          class_type: "HIIT & Core",
          trainer_name: "Coach Sarah",
          time: "06:00 PM",
          available_seats: 3,
          booking_status: "open",
        },
        {
          class_uuid: "cls-yoga-2",
          class_name: "Mobility Flow",
          class_type: "Yoga & Flex",
          trainer_name: "Coach Elena",
          time: "07:30 AM",
          available_seats: 8,
          booking_status: "booked",
        },
      ],
      bookClass: {
        isPending: false,
        mutate: (uuid) => bookedUuids.push(uuid),
      },
      cancelClass: {
        isPending: false,
        mutate: (uuid) => cancelledUuids.push(uuid),
      },
      navigation: {
        navigate: (route, params) => navCalls.push({ route, params }),
      },
    },
  };

  const harness = createTestHarness(MemberWorkoutScreenView, { model });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  // Verify real workout metrics & exercises
  assert.ok(text.includes("82%"), "Should render real consistency 82%");
  assert.ok(text.includes("1,450"), "Should render real active energy 1,450");
  assert.ok(text.includes("Deadlift Hypertrophy"), "Should render real workout plan name");
  assert.ok(text.includes("Romanian Deadlift"), "Should render real exercise item");
  assert.ok(text.includes("TRAINING PLANS & CLASSES"), "Should render Workouts header kicker");
  assert.ok(
    harness.findNodes(tree, (n) => n.type === "Image" && n.props?.accessibilityLabel === "PulseFit logo")[0],
    "Workouts tab should render PulseFit logo Image in top-left header",
  );

  // Click Start Workout -> should navigate to MemberWorkoutSession with workoutPlanUuid
  const startBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Start Workout",
  )[0];
  assert.ok(startBtn, "Start Workout button should exist");
  startBtn.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberWorkoutSession");
  assert.equal(navCalls.at(-1).params.workoutPlanUuid, "wp-back-1");

  // Switch to Gym Classes segment
  const classesTabBtn = harness.findNodes(
    tree,
    (n) =>
      n.type === "Pressable" &&
      harness.collectText(n).includes("Gym Classes"),
  )[0];
  assert.ok(classesTabBtn, "Gym Classes segment button should exist");
  classesTabBtn.props.onPress();

  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Metabolic HIIT Blast"), "Should render real gym class name");
  assert.ok(text.includes("3 spots left"), "Should render real available seats");

  // Book open class -> should call bookClass.mutate("cls-hiit-1")
  const bookBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Book Spot for Metabolic HIIT Blast",
  )[0];
  assert.ok(bookBtn, "Book Spot button should exist");
  bookBtn.props.onPress();
  assert.deepEqual(bookedUuids, ["cls-hiit-1"]);

  // Cancel booked class -> should call cancelClass.mutate("cls-yoga-2")
  const cancelBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Cancel Mobility Flow",
  )[0];
  assert.ok(cancelBtn, "Cancel class button should exist");
  cancelBtn.props.onPress();
  assert.deepEqual(cancelledUuids, ["cls-yoga-2"]);
});

test("5. Tab 3 — Nutrition (MemberMealPlanScreenView) renders real meal macros/water and calls completeMeal.mutate", () => {
  const { MemberMealPlanScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberMealPlanScreen.tsx"),
  );

  const completedMeals = [];
  const waterUpdates = [];

  const model = {
    kind: "view1",
    props: {
      query: {
        isLoading: false,
        data: [
          {
            meal_plan_uuid: "mp-lean-1",
            meal_plan_name: "Lean Recomp Nutrition",
            calories_per_day: 2200,
            water_target_ml: 3000,
            water_intake_ml: 2000,
            trainer_notes: "High Protein Recovery",
            completion_status: "pending",
            meals: [
              { name: "Greek Yogurt", quantity: "200g", calories: 220, protein: 22, carbs: 14, fat: 5 },
              { name: "Grilled Chicken", quantity: "250g", calories: 410, protein: 62, carbs: 0, fat: 14 },
            ],
          },
        ],
      },
      setWaterMl: (val) => waterUpdates.push(val),
      completeMeal: {
        isPending: false,
        mutate: (payload) => completedMeals.push(payload),
      },
    },
  };

  const harness = createTestHarness(MemberMealPlanScreenView, { model });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  assert.ok(text.includes("Lean Recomp Nutrition"), "Should render real meal plan title");
  assert.ok(!text.includes("Greek Yogurt 200g"), "Food list should stay hidden until Show food list is tapped");
  const showFoodsBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Show food list for Lean Recomp Nutrition",
  )[0];
  assert.ok(showFoodsBtn, "Show food list toggle should exist");
  showFoodsBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Greek Yogurt 200g"), "Should render real food chip from backend meal items after expanding");
  assert.ok(text.includes("2,200 kcal"), "Should render real daily calorie target");
  assert.ok(text.includes("MACRONUTRIENTS & HYDRATION"), "Should render Nutrition header kicker");
  assert.ok(
    harness.findNodes(tree, (n) => n.type === "Image" && n.props?.accessibilityLabel === "PulseFit logo")[0],
    "Nutrition tab should render PulseFit logo Image in top-left header",
  );

  // Add +250 ml water
  const addGlassBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Add 250 ml Glass",
  )[0];
  assert.ok(addGlassBtn, "Add 250 ml Glass button should exist");
  addGlassBtn.props.onPress();
  assert.ok(waterUpdates.length > 0, "Should sync water intake with controller setWaterMl");

  // Re-render and press Mark Complete -> should invoke completeMeal.mutate with mealPlanUuid and waterMl
  tree = harness.renderTree();
  const markCompleteBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Mark Lean Recomp Nutrition complete",
  )[0];
  assert.ok(markCompleteBtn, "Mark Complete button should exist");
  markCompleteBtn.props.onPress();
  assert.equal(completedMeals.length, 1);
  assert.equal(completedMeals[0].mealPlanUuid, "mp-lean-1");
  assert.equal(typeof completedMeals[0].waterMl, "number");
});

test("6. Tab 4 — Pass / Gym Access (MemberAttendanceScreenView) renders real pass & attendance stats, validates home gym, and purges all simulation code", () => {
  const { MemberAttendanceScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberAttendanceScreen.tsx"),
  );

  const qrActions = [];
  const scannedTokens = [];

  const model = {
    kind: "view1",
    props: {
      homeGymId: "gym-zd-moshi-1",
      profile: {
        gym_id: "gym-zd-moshi-1",
        member_name: "Ganesh Raskar",
        member_code: "MBR-B46D7FB8E967",
        gym_name: "ZD Fitness Moshi",
        membership_status: "active",
      },
      membership: {
        gym_id: "gym-zd-moshi-1",
        membership_plan_name: "Basic Plan",
        plan_duration_days: 30,
        expiry_date: "2026-11-17",
        status: "active",
      },
      data: {
        today_status: "not_checked_in",
        can_check_in: true,
        can_check_out: false,
        today_visit_count: 1,
        daily_visit_limit: 2,
        attendance_percentage: 64,
        monthly_attendance_count: 16,
        missed_days: 3,
        history: [
          {
            attendance_uuid: "att-1",
            gym_name: "ZD Fitness",
            check_in_at: "2026-11-06T08:48:00Z",
            check_out_at: "2026-11-06T10:15:00Z",
          },
        ],
      },
      showQr: (action) => qrActions.push(action),
      scanMutation: {
        isPending: false,
        mutate: (token, opts) => {
          scannedTokens.push(token);
          opts?.onSuccess?.({ check_out_at: null });
        },
      },
      cameraPermission: { granted: true },
      checkIn: {
        mutate: () => {},
      },
      checkOut: {
        mutate: () => {},
      },
    },
  };

  const harness = createTestHarness(MemberAttendanceScreenView, { model });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  assert.ok(text.includes("ZD FITNESS PASS"), "Should render real gym pass header");
  assert.ok(text.includes("#MBR-B46D7FB8E967"), "Should render real member code");
  assert.ok(text.includes("Basic Plan (30d)"), "Should render real plan name and duration");
  assert.ok(text.includes("1/2"), "Should render real today_visit_count/daily_visit_limit (1/2)");
  assert.ok(text.includes("64%"), "Should render real attendance_percentage (64%)");
  assert.ok(text.includes("3 Days"), "Should render real missed_days (3 Days)");
  assert.ok(text.includes("TURNSTILE ACCESS & ATTENDANCE"), "Should render Pass header kicker");
  assert.ok(
    harness.findNodes(tree, (n) => n.type === "Image" && n.props?.accessibilityLabel === "PulseFit logo")[0],
    "Pass tab should render PulseFit logo Image in top-left header",
  );

  // Flip pass card -> should open inline QR scanner (CameraView), NOT static QRCode
  const flipCardBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Tap pass card to flip to QR scanner",
  )[0];
  assert.ok(flipCardBtn, "Pass card flip button should exist");
  flipCardBtn.props.onPress();
  assert.deepEqual(qrActions, [], "Flipping pass card should NOT request static QR token via showQr");

  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Scan Gym QR Code"), "Should render back of pass card with inline QR scanner");
  assert.ok(text.includes("Align Daily QR in Frame"), "Inline scanner should display Align Daily QR prompt");

  // Verify NO static QRCode rendered and real inline CameraView IS rendered
  const qrNode = harness.findNodes(tree, (n) => n.type === "QRCode")[0];
  assert.equal(qrNode, undefined, "Static QRCode must NOT render on back of pass card");
  const inlineCameraNode = harness.findNodes(tree, (n) => n.type === "CameraView")[0];
  assert.ok(inlineCameraNode, "Inline CameraView QR scanner should render on back of flipped pass card");
  assert.ok(typeof inlineCameraNode.props.onBarcodeScanned === "function", "Inline CameraView should have onBarcodeScanned handler");

  // Flip card back to front face
  const flipBackBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Tap card again to flip back",
  )[0];
  assert.ok(flipBackBtn, "Flip back button should exist on scanner card face");
  flipBackBtn.props.onPress();

  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Tap to flip"), "Should flip back to front pass card");

  // Also test flipping directly to inline scanner and validating foreign + home gym scans
  harness
    .findNodes(tree, (n) => n.props?.accessibilityLabel === "Tap pass card to flip to QR scanner")[0]
    .props.onPress();
  tree = harness.renderTree();

  // Open QR Scanner modal via main action button -> should mount modal CameraView (only 1 CameraView active at a time)
  const openScannerBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Open QR Scanner for Gym Check-In",
  )[0];
  assert.ok(openScannerBtn, "Open QR Scanner button should exist");
  openScannerBtn.props.onPress();

  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Align Daily QR in Frame"), "Scanner modal should display viewfinder with Align Daily QR prompt");
  assert.equal(
    harness.findNodes(tree, (n) => n.type === "CameraView").length,
    1,
    "Only one CameraView should be mounted at a time when full-screen modal opens over flipped card",
  );

  // ASSERTION: Simulation button and simulation helper text are completely purged
  const simulateNodes = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Simulate Successful Check-In",
  );
  assert.equal(simulateNodes.length, 0, "Green simulate button must be completely deleted");
  assert.ok(!text.includes("Simulate scanning the daily gym door QR code"), "Simulation helper text must be purged");
  assert.ok(!text.includes("Simulate Successful Check-In"), "Simulate label must be purged");

  // Test CameraView scan with foreign gym QR code -> Access Denied
  let cameraNode = harness.findNodes(tree, (n) => n.type === "CameraView")[0];
  assert.ok(cameraNode, "CameraView should be rendered when camera permission is granted");
  assert.ok(typeof cameraNode.props.onBarcodeScanned === "function", "CameraView should have onBarcodeScanned handler");

  cameraNode.props.onBarcodeScanned({
    data: JSON.stringify({ gym_id: "gym-other-branch", token: "foreign-tok-123" }),
  });

  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Access Denied: Unrecognized Gym QR"), "Should display Access Denied for mismatched gym QR");
  assert.ok(text.includes("restricted to your registered home gym"), "Should display registered home gym message");
  assert.equal(scannedTokens.length, 0, "Mismatched gym scan must NOT submit to backend mutation");

  // Tap "Try Again" to reset scanner
  const retryBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Try Again",
  )[0];
  assert.ok(retryBtn, "Try Again button should exist on Access Denied banner");
  retryBtn.props.onPress();

  tree = harness.renderTree();

  // Test CameraView scan with registered home gym QR code -> Successful Check-In
  cameraNode = harness.findNodes(tree, (n) => n.type === "CameraView")[0];
  assert.ok(cameraNode, "CameraView should be active after resetting");
  cameraNode.props.onBarcodeScanned({
    data: JSON.stringify({ gym_id: "gym-zd-moshi-1", token: "tok-home-valid-999" }),
  });

  assert.deepEqual(scannedTokens, ["tok-home-valid-999"], "Matching home gym QR must submit token to scanMutation");
});

test("7. Tab 5 — Profile (MemberProfileScreenView) renders real vitals/membership/awards and submits profile update", async () => {
  const { MemberProfileScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberProfileScreen.tsx"),
  );

  let submitCalled = 0;

  const model = {
    kind: "view1",
    props: {
      profile: {
        member_name: "Sakshi Sharma",
        email: "sakshi@pulsefit.com",
        gym_name: "ZD Fitness Moshi",
        fitness_goal: "Fat Loss",
        membership_status: "active",
        weight: 58.5,
        height: 164,
        bmi: 21.8,
      },
      membership: {
        membership_plan_name: "Pro Annual",
        plan_duration_days: 365,
        plan_price_cents: 499900,
        days_remaining: 240,
        status: "active",
      },
      progressLogs: [
        {
          weight: 58.5,
          bmi: 21.8,
        },
      ],
      goals: [
        {
          goal_name: "Fat Loss",
          target_weight: 54.0,
        },
      ],
      rewards: [{ reward_uuid: "r1" }, { reward_uuid: "r2" }, { reward_uuid: "r3" }, { reward_uuid: "r4" }],
      trainer: {
        trainer_name: "Rohit Verma",
      },
      trainerFeedback: {
        rating: 4.8,
      },
      form: {
        phone: "9876543210",
        weight: "58.5",
        height: "164",
        fitnessGoal: "Fat Loss",
      },
      setForm: () => {},
      updateProfile: { isPending: false, error: null },
      submit: async () => {
        submitCalled += 1;
        return true;
      },
    },
  };

  const harness = createTestHarness(MemberProfileScreenView, { model });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  assert.ok(text.includes("Sakshi Sharma"), "Should render real member name");
  assert.ok(text.includes("58.5 kg"), "Should render real weight 58.5 kg");
  assert.ok(text.includes("MEMBER OVERVIEW & SETTINGS"), "Should render Profile header kicker");
  assert.ok(
    harness.findNodes(tree, (n) => n.type === "Image" && n.props?.accessibilityLabel === "PulseFit logo")[0],
    "Profile tab should render PulseFit logo Image in top-left header",
  );
  assert.ok(text.includes("Target: 54.0 kg"), "Should render real target weight 54.0 kg");
  assert.ok(text.includes("21.8"), "Should render real BMI 21.8");
  assert.ok(text.includes("164 cm"), "Should render real height 164 cm");
  assert.ok(text.includes("Pro Annual (365 Days)"), "Should render real membership plan");
  assert.ok(text.includes("View 4 Badges"), "Should render real rewards count (4 Badges)");
  assert.ok(text.includes("Rate Trainer Rohit Verma (4.8 ★)"), "Should render real trainer name & feedback rating");

  // Toggle Edit drawer and click Save Changes -> should invoke submit()
  const editBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Edit profile",
  )[0];
  assert.ok(editBtn, "Edit profile button should exist");
  editBtn.props.onPress();

  tree = harness.renderTree();
  const saveBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Save Changes",
  )[0];
  assert.ok(saveBtn, "Save Changes button should appear when editing");
  await saveBtn.props.onPress();
  assert.equal(submitCalled, 1, "Clicking Save Changes should invoke submit() mutation");
});

test("8. Strict Zero/Empty Data Check: Mobile screens never render hardcoded dummy names, fake vitals, fake workouts, fake meals, or fake check-in sessions", () => {
  const { MemberDashboardScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
  );
  const { MemberWorkoutScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
  );
  const { MemberMealPlanScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberMealPlanScreen.tsx"),
  );
  const { MemberAttendanceScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberAttendanceScreen.tsx"),
  );
  const { MemberProfileScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberProfileScreen.tsx"),
  );

  // Tab 1 Empty check
  const dashModel = {
    kind: "view1",
    props: {
      memberName: "Priya",
      todayCalories: 0,
      caloriesTarget: 0,
      sensorSteps: 0,
      workouts: [],
      classes: [],
      trainer: null,
      meals: [],
      unreadNotifications: [],
    },
  };
  const dashHarness = createTestHarness(MemberDashboardScreenView, { model: dashModel });
  const dashText = dashHarness.collectText(dashHarness.renderTree());
  assert.ok(!dashText.includes("Trainer Rohit"), "Must not leak fake 'Trainer Rohit'");
  assert.ok(!dashText.includes("Back Workout"), "Must not leak fake 'Back Workout'");
  assert.ok(!dashText.includes("Maintenance Meal"), "Must not leak fake 'Maintenance Meal'");
  assert.ok(dashText.includes("No activities scheduled for today"), "Must show clean schedule empty notice");
  assert.ok(dashText.includes("No Trainer Assigned"), "Must show 'No Trainer Assigned'");

  // Tab 2 Empty check
  const workoutModel = {
    kind: "view1",
    props: {
      completed: 0,
      consistency: 0,
      calories: 0,
      duration: 0,
      workouts: [
        {
          workout_plan_uuid: "w-empty",
          workout_plan_name: "Beginner Routine",
          completion_status: "pending",
        },
      ],
      classes: [],
      bookClass: { isPending: false, mutate: () => {} },
      cancelClass: { isPending: false, mutate: () => {} },
    },
  };
  const workoutHarness = createTestHarness(MemberWorkoutScreenView, { model: workoutModel });
  const workoutText = workoutHarness.collectText(workoutHarness.renderTree());
  assert.ok(!workoutText.includes("Band Pull Aparts"), "Must not leak fake 'Band Pull Aparts'");
  assert.ok(!workoutText.includes("Coach Sarah"), "Must not leak fake 'Coach Sarah'");
  assert.ok(!workoutText.includes("Studio 1"), "Must not leak fake 'Studio 1'");

  // Tab 3 Empty check
  const mealModel = {
    kind: "view1",
    props: {
      query: { isLoading: false, data: [] },
      setWaterMl: () => {},
      completeMeal: { isPending: false, mutate: () => {} },
    },
  };
  const mealHarness = createTestHarness(MemberMealPlanScreenView, { model: mealModel });
  const mealText = mealHarness.collectText(mealHarness.renderTree());
  assert.ok(!mealText.includes("Maintenance Nutrition"), "Must not leak fake 'Maintenance Nutrition'");
  assert.ok(!mealText.includes("Almonds 57g"), "Must not leak fake 'Almonds 57g'");
  assert.ok(!mealText.includes("Amaranth 371 kcal"), "Must not leak fake 'Amaranth 371 kcal'");
  assert.ok(mealText.includes("No Assigned Meal Plans"), "Must show authentic empty state");

  // Tab 4 Empty check
  const attModel = {
    kind: "view1",
    props: {
      profile: null,
      membership: null,
      data: {
        today_visit_count: 0,
        daily_visit_limit: 1,
        attendance_percentage: 0,
        monthly_attendance_count: 0,
        missed_days: 0,
        history: [],
      },
      checkIn: { mutate: () => {} },
      checkOut: { mutate: () => {} },
    },
  };
  const attHarness = createTestHarness(MemberAttendanceScreenView, { model: attModel });
  const attText = attHarness.collectText(attHarness.renderTree());
  assert.ok(!attText.includes("Nov 17, 2026"), "Must not leak fake date 'Nov 17, 2026'");
  assert.ok(!attText.includes("08:48 AM"), "Must not leak fake session time '08:48 AM'");
  assert.ok(!attText.includes("Ganesh Raskar"), "Must not leak fake name 'Ganesh Raskar'");
  assert.ok(!attText.includes("MBR-B46D7FB8E967"), "Must not leak fake code 'MBR-B46D7FB8E967'");
  assert.ok(attText.includes("No recent check-in sessions recorded"), "Must show clean attendance empty notice");

  // Tab 5 Empty check
  const profileModel = {
    kind: "view1",
    props: {
      profile: {
        member_name: "Sneha Patil",
        email: "sneha@example.com",
      },
      membership: null,
      progressLogs: [],
      goals: [],
      rewards: [],
      trainer: null,
      trainerFeedback: null,
      updateProfile: { isPending: false },
      submit: async () => true,
    },
  };
  const profileHarness = createTestHarness(MemberProfileScreenView, { model: profileModel });
  const profileText = profileHarness.collectText(profileHarness.renderTree());
  assert.ok(!profileText.includes("62.0 kg"), "Must not leak fake weight '62.0 kg'");
  assert.ok(!profileText.includes("165 cm"), "Must not leak fake height '165 cm'");
  assert.ok(!profileText.includes("22.8"), "Must not leak fake BMI '22.8'");
  assert.ok(!profileText.includes("30-Day Star"), "Must not leak fake award '30-Day Star'");
  assert.ok(!profileText.includes("Trainer Rohit"), "Must not leak fake 'Trainer Rohit'");
  assert.ok(profileText.includes("--"), "Must render placeholder '--' when vitals not recorded");
  assert.ok(profileText.includes("No badges unlocked yet"), "Must show authentic empty badges notice");
  assert.ok(profileText.includes("No trainer assigned"), "Must show no trainer assigned");
});

test("9. Member Settings Screen (MemberSettingsView) renders segmented tabs, user card, theme controls, and security forms", () => {
  const { MemberSettingsView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberSettingsView.tsx"),
  );

  let submitPasswordCalled = 0;
  let colorSchemeSet = "";
  let navTarget = "";

  const settingsModel = {
    kind: "view1",
    props: {
      user: { full_name: "Mahesh Raskar", email: "maheshzraskarvip@gmail.com", gym_name: "ZD Fitness" },
      profile: { member_name: "Mahesh Raskar", email: "maheshzraskarvip@gmail.com", gym_name: "ZD Fitness" },
      oldPassword: "old-secret-password",
      setOldPassword: () => {},
      newPassword: "new-super-secret-password",
      setNewPassword: () => {},
      changePassword: { isPending: false },
      submitPassword: () => { submitPasswordCalled++; },
      notifications: true,
      setNotifications: () => {},
      privacy: true,
      setPrivacy: () => {},
      appleWatchSync: true,
      setAppleWatchSync: () => {},
      faceIdAuth: true,
      setFaceIdAuth: () => {},
      isDark: true,
      setColorScheme: (scheme) => { colorSchemeSet = scheme; },
      navigation: {
        canGoBack: () => true,
        goBack: () => { navTarget = "goBack"; },
        navigate: (screen) => { navTarget = screen; },
      },
      logout: { isPending: false, mutate: () => {} },
    },
  };

  const harness = createTestHarness(MemberSettingsView, { model: settingsModel });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  // Assert user identity banner
  assert.ok(text.includes("Mahesh Raskar"), "User name should be rendered");
  assert.ok(text.includes("maheshzraskarvip@gmail.com"), "User email should be rendered");
  assert.ok(text.includes("ZD Fitness Member • Verified Pass"), "Verified pass badge should be rendered");

  // Assert Segmented tabs
  assert.ok(text.includes("Preferences"), "Preferences tab should exist");
  assert.ok(text.includes("Appearance"), "Appearance tab should exist");
  assert.ok(text.includes("Security"), "Security tab should exist");

  // Assert Return to Dashboard button
  const dashBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Return to Dashboard",
  )[0];
  assert.ok(dashBtn, "Return to Dashboard button should exist");
  dashBtn.props.onPress();
  assert.equal(navTarget, "goBack", "Clicking Return to Dashboard should navigate back");

  // Switch to Appearance tab
  const appearanceTab = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Appearance",
  )[0];
  assert.ok(appearanceTab, "Appearance tab should be found");
  appearanceTab.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("DISPLAY & APPEARANCE"), "Should switch to Display & Appearance");

  // Switch to Security tab
  const securityTab = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Security",
  )[0];
  assert.ok(securityTab, "Security tab should be found");
  securityTab.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("PASSWORD & AUTHENTICATION"), "Should switch to Security");

  const changePassBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityRole === "button" && n.props?.onPress && harness.collectText(n).includes("Change Password"),
  )[0];
  assert.ok(changePassBtn, "Change Password button should be clickable");
  changePassBtn.props.onPress();
  assert.equal(submitPasswordCalled, 1, "Clicking Change Password should invoke submitPassword()");
});

test("10. Workouts & Schedule Navigation Flow: Summary, Schedule, Book Class, and Today's Schedule triggers focus Workouts Window", () => {
  const { MemberDashboardScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
  );
  const { MemberWorkoutScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberWorkoutScreen.tsx"),
  );

  const navCalls = [];
  const dashModel = {
    kind: "view1",
    props: {
      authUid: "usr-auth-101",
      dashboard: { visits_this_month: 4 },
      workouts: [
        {
          workout_plan_uuid: "wp-99",
          workout_plan_name: "Strength Circuit",
          completion_status: "pending",
        },
      ],
      todayWorkout: {
        workout_plan_uuid: "wp-99",
        workout_plan_name: "Strength Circuit",
        completion_status: "pending",
      },
      classes: [],
      trainer: {
        trainer_uuid: "tr-1",
        trainer_name: "Coach Vikram",
        specialization: "Head Coach",
      },
      navigateTo: (route, params) => navCalls.push({ route, params }),
    },
  };

  const dashHarness = createTestHarness(MemberDashboardScreenView, { model: dashModel });
  const dashTree = dashHarness.renderTree();

  // 1. Book Class CTA on Dashboard -> opens MemberWorkout window ({ tab: "classes" })
  const bookClassTile = dashHarness.findNodes(
    dashTree,
    (n) => n.props?.accessibilityLabel === "Book Class",
  )[0];
  assert.ok(bookClassTile, "Book Class quick action tile should exist");
  bookClassTile.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberWorkout");
  assert.equal(navCalls.at(-1).params.tab, "classes");

  // 2. Today's Schedule header & View All -> opens MemberWorkout window ({ tab: "classes" })
  const todaySchedHeader = dashHarness.findNodes(
    dashTree,
    (n) => n.props?.accessibilityLabel === "Open Today's Schedule",
  )[0];
  assert.ok(todaySchedHeader, "Today's Schedule header trigger should exist");
  todaySchedHeader.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberWorkout");
  assert.equal(navCalls.at(-1).params.tab, "classes");

  const viewAllSchedBtn = dashHarness.findNodes(
    dashTree,
    (n) => n.props?.accessibilityLabel === "View All Schedule",
  )[0];
  assert.ok(viewAllSchedBtn, "View All Schedule button should exist");
  viewAllSchedBtn.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberWorkout");
  assert.equal(navCalls.at(-1).params.tab, "classes");

  // 3. Assigned Trainer card shows clean trainer info only and opens MemberTrainer page on press
  const trainerCardBtn = dashHarness.findNodes(
    dashTree,
    (n) => n.props?.accessibilityLabel === "Open Trainer Profile",
  )[0];
  assert.ok(trainerCardBtn, "Clickable Trainer info card should exist");
  assert.equal(
    dashHarness.findNodes(dashTree, (n) => n.props?.accessibilityLabel === "Message Trainer").length,
    0,
    "Message Trainer button should be removed from Summary Trainer card",
  );
  assert.equal(
    dashHarness.findNodes(dashTree, (n) => n.props?.accessibilityLabel === "Schedule with Trainer").length,
    0,
    "Schedule with Trainer button should be removed from Summary Trainer card",
  );
  trainerCardBtn.props.onPress();
  assert.equal(navCalls.at(-1).route, "MemberTrainer");

  // 4. Workouts Screen with { tab: "classes" } renders Gym Classes directly in the Workouts window without any modal
  const bookedClasses = [];
  const workoutModel = {
    kind: "view1",
    props: {
      authUid: "usr-auth-101",
      routeParams: {
        tab: "classes",
      },
      workouts: [
        {
          workout_plan_uuid: "wp-99",
          workout_plan_name: "Strength Circuit",
          goal: "Hypertrophy",
          completion_status: "pending",
        },
      ],
      classes: [
        {
          class_uuid: "cls-spin-9",
          class_name: "Endurance Spin",
          class_type: "Cardio",
          trainer_name: "Coach Neha",
          time: "05:30 PM",
          available_seats: 5,
          booking_status: "open",
        },
      ],
      bookClass: {
        isPending: false,
        mutate: (uuid) => bookedClasses.push(uuid),
      },
      cancelClass: {
        isPending: false,
        mutate: () => {},
      },
    },
  };

  const workoutHarness = createTestHarness(MemberWorkoutScreenView, { model: workoutModel });
  const workoutTree = workoutHarness.renderTree();
  const workoutText = workoutHarness.collectText(workoutTree);

  assert.ok(!workoutText.includes("Book a Gym Class"), "Should NOT render any Book a Gym Class popup modal");
  assert.ok(workoutText.includes("TRAINING & PROGRAMS"), "Should render TRAINING & PROGRAMS kicker in Workouts window");
  assert.ok(workoutText.includes("WORKOUT GOAL"), "Should render WORKOUT GOAL single-ring card in Workouts window");
  assert.ok(!workoutText.includes("Workouts"), "Should NOT render removed 'Workouts' heading under TRAINING & PROGRAMS");
  assert.ok(workoutText.includes("Endurance Spin"), "Should render Gym Classes tab inside Workouts window");

  const bookBtn = workoutHarness.findNodes(
    workoutTree,
    (n) => n.props?.accessibilityLabel === "Book Spot for Endurance Spin",
  )[0];
  assert.ok(bookBtn, "Book Spot button should exist in Workouts window");
  bookBtn.props.onPress();
  assert.deepEqual(bookedClasses, ["cls-spin-9"]);
});

test("11. Responsive Device Matrix (320px–440px+), Safe-Area Insets & Fluid Scaling across all Mobile Screens", () => {
  const themeMod = compileTsxFile(path.join(mobileDir, "theme/theme.ts"));
  assert.equal(typeof themeMod.getMobileViewportMetrics, "function");

  const viewports = [
    { name: "iPhone SE (320px)", width: 320, height: 568, expectedPad: 12, expectedSvg: 124 },
    { name: "iPhone 13 mini (375px)", width: 375, height: 812, expectedPad: 14, expectedSvg: 138 },
    { name: "iPhone 16 Pro (393px)", width: 393, height: 852, expectedPad: 16, expectedSvg: 152 },
    { name: "Pixel 9 Pro (414px)", width: 414, height: 896, expectedPad: 18, expectedSvg: 158 },
    { name: "iPhone 16 Pro Max (430px)", width: 430, height: 932, expectedPad: 18, expectedSvg: 158 },
  ];

  const origUseWindowDimensions = nativeMock.useWindowDimensions;
  try {
    for (const vpSpec of viewports) {
      nativeMock.useWindowDimensions = () => ({ width: vpSpec.width, height: vpSpec.height });
      const metrics = themeMod.getMobileViewportMetrics(vpSpec.width, vpSpec.height, {
        top: 54,
        bottom: 34,
        left: 0,
        right: 0,
      });

      assert.equal(
        metrics.horizontalPadding,
        vpSpec.expectedPad,
        `${vpSpec.name} should have horizontalPadding=${vpSpec.expectedPad}`,
      );
      assert.ok(
        metrics.safeBottomPadding >= 34,
        `${vpSpec.name} should preserve bottom safe-area inset`,
      );
      assert.ok(
        metrics.heroTitleSize >= 26 && metrics.heroTitleSize <= 34,
        `${vpSpec.name} heroTitleSize should clamp between 26 and 34`,
      );

      const { MemberDashboardScreenView } = compileTsxFile(
        path.join(mobileDir, "screens/member/MemberDashboardScreen.tsx"),
      );
      const dashHarness = createTestHarness(MemberDashboardScreenView, {
        model: {
          kind: "view1",
          props: {
            dashboard: { visits_this_month: 8 },
            workouts: [],
            classes: [],
            navigateTo: () => {},
          },
        },
      });
      const dashTree = dashHarness.renderTree();

      // Verify Activity Rings SVG scales proportionally to viewport width
      const svgNode = dashHarness.findNodes(dashTree, (n) => n.type === "Svg")[0];
      assert.ok(svgNode, `${vpSpec.name}: Activity Rings Svg should render`);
      assert.equal(
        svgNode.props.width,
        vpSpec.expectedSvg,
        `${vpSpec.name}: Svg width should be ${vpSpec.expectedSvg}`,
      );

      // Verify Header Notification & Profile buttons meet >= 44x44px touch target
      const notifBtn = dashHarness.findNodes(
        dashTree,
        (n) => n.props?.accessibilityLabel === "Notifications",
      )[0];
      const flatStyle = nativeMock.StyleSheet.flatten(notifBtn.props.style);
      assert.ok(
        flatStyle.minWidth >= 44 && flatStyle.minHeight >= 44,
        `${vpSpec.name}: Notification icon touch target should be at least 44x44`,
      );
    }
  } finally {
    nativeMock.useWindowDimensions = origUseWindowDimensions;
  }
});

test("12. Nutrition Tab renders PulseFit Default workout-matched plan, date-wise strip, persisted 0L water start, and food-picker *_g macros without NaN%", () => {
  const { MemberMealPlanScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberMealPlanScreen.tsx"),
  );

  const selectedDates = [];
  const waterDeltas = [];
  const calorieDeltas = [];
  const deletedPlans = [];
  const deletedCompletedPlans = [];
  const restoredDefaultDates = [];
  const removedFoods = [];
  const deletedCompletedFoods = [];
  const toggledFoods = [];
  const splitCalls = [];
  const reminderPatches = [];
  let testMealTriggers = 0;
  let uploadSoundCalls = 0;
  let restoreFoodsCalls = 0;

  const model = {
    kind: "view1",
    props: {
      query: { isLoading: false, data: [] },
      nutritionQuery: { isLoading: false, isRefetching: false, refetch: () => {} },
      nutritionDay: {
        date: "2026-12-10",
        day_name: "Thursday",
        date_label: "Dec 10",
        is_today: true,
        meal_source: "default",
        is_default_plan: true,
        matched_workout_title: "Shoulders Workout",
        matched_workout_source: "default",
        matched_workout_profile: "strength_moderate",
        is_rest_day: false,
        base_target_kcal: 2236,
        active_burn_kcal: 380,
        effective_burn_kcal: 380,
        total_target_kcal: 2616,
        food_logged_kcal: 0,
        remaining_kcal: 2616,
        manual_calorie_offset: 0,
        macro_split: { protein_pct: 33, carbs_pct: 40, fat_pct: 27 },
        target_protein_g: 216,
        target_carbs_g: 262,
        target_fat_g: 78,
        logged_protein_g: 0,
        logged_carbs_g: 0,
        logged_fat_g: 0,
        macro_target_locked: false,
        water_logged_ml: 0,
        water_target_ml: 3500,
        workout_sessions_completed: 1,
        plans: [
          {
            meal_plan_uuid: "pf-def-2026-12-10",
            meal_plan_name: "PulseFit Fuel — Shoulders Workout",
            calories_per_day: 2616,
            water_target_ml: 3500,
            water_intake_ml: 0,
            is_default_plan: true,
            meal_source: "default",
            completion_status: "not_started",
            meals: [
              {
                food_name: "Rolled Oats & Whey",
                meal_type: "Breakfast",
                scheduled_time: "08:00",
                calories: 520,
                protein_g: 42,
                carbs_g: 60,
                fat_g: 12,
                alternatives: [
                  {
                    food_name: "Moong Dal Cheela & Curd",
                    quantity: "2 cheelas",
                    calories: 520,
                    protein_g: 42,
                    carbs_g: 60,
                    fat_g: 12,
                  },
                ],
              },
            ],
          },
        ],
        weekly_schedule: [
          {
            date: "2026-12-10",
            day: "Thursday",
            short_day: "Thu",
            date_label: "Dec 10",
            is_today: true,
            is_selected: true,
            is_rest_day: false,
            workout_title: "Shoulders Workout",
            workout_source: "default",
            workout_profile: "strength_moderate",
            meal_source: "default",
            is_default_plan: true,
            meal_plan_uuid: "pf-def-2026-12-10",
            meal_plan_name: "PulseFit Fuel — Shoulders Workout",
            calories_target: 2616,
            water_target_ml: 3500,
            completed: false,
          },
          {
            date: "2026-12-13",
            day: "Sunday",
            short_day: "Sun",
            date_label: "Dec 13",
            is_today: false,
            is_selected: false,
            is_rest_day: true,
            workout_title: "Rest & Active Recovery",
            workout_source: "rest",
            workout_profile: "rest",
            meal_source: "default",
            is_default_plan: true,
            meal_plan_uuid: "pf-def-2026-12-13",
            meal_plan_name: "PulseFit Recovery Plan (Sunday)",
            calories_target: 2136,
            water_target_ml: 2750,
            completed: false,
          },
        ],
      },
      defaultMealCatalog: {
        weekdays: ["Monday", "Tuesday"],
        workout_meal_plans: [
          {
            workout_key: "shoulders",
            workout_title: "Shoulders Workout",
            workout_profile: "strength_moderate",
            title: "PulseFit Shoulder & Mobility Fuel",
            category: "Muscle Gain",
            focus: "Shoulders",
            nutrition_goal: "Balanced protein",
            calories_per_day: 2616,
            water_target_ml: 3500,
            macro_split: { protein_pct: 33, carbs_pct: 40, fat_pct: 27 },
            target_protein_g: 216,
            target_carbs_g: 262,
            target_fat_g: 78,
            pre_workout_tip: "Quick carbs",
            post_workout_tip: "Protein shake",
            hydration_tip: "3.5 L water",
            meal_count: 5,
            meals: [],
          },
        ],
      },
      setSelectedDate: (d) => selectedDates.push(d),
      adjustWater: (delta) => waterDeltas.push(delta),
      adjustCalories: (delta) => calorieDeltas.push(delta),
      deleteMeal: { isPending: false, mutate: (payload) => deletedPlans.push(payload) },
      deleteCompletedMeal: { isPending: false, mutate: (payload) => deletedCompletedPlans.push(payload) },
      restoreDefaultMeal: { isPending: false, mutate: (dateIso) => restoredDefaultDates.push(dateIso) },
      removeDefaultFood: (foodKey) => removedFoods.push(foodKey),
      deleteCompletedFood: (foodKey) => deletedCompletedFoods.push(foodKey),
      restoreDefaultFoods: () => {
        restoreFoodsCalls += 1;
      },
      toggleFoodCompleted: (foodKey, done) => toggledFoods.push({ foodKey, done }),
      splitFood: (foodId, parts, times) => splitCalls.push({ foodId, parts, times }),
      unsplitFood: () => {},
      reminderSettings: {
        enabled: true,
        wake_time: "07:00",
        sleep_time: "22:30",
        meal_reminders_enabled: true,
        meal_reminder_mode: "alarm",
        water_reminders_enabled: true,
        water_reminder_mode: "notification",
        water_interval_minutes: 120,
        alarm_tone: "pulse_alarm",
        custom_sound_id: null,
        custom_sound_name: null,
        custom_sound_mime: null,
        custom_sound_url: null,
        snooze_minutes: 10,
        meal_time_overrides: {},
        water_custom_times: [],
      },
      updateReminderSettings: { isPending: false, mutate: (patch) => reminderPatches.push(patch) },
      uploadReminderSound: { isPending: false },
      deleteReminderSound: { isPending: false, mutate: () => {} },
      reminderEngine: {
        activeAlarm: null,
        activeNotice: null,
        soundUploadError: null,
        previewAlarmSound: () => {},
        triggerTestReminder: (kind) => {
          if (kind === "meal") testMealTriggers += 1;
        },
        pickAndUploadSound: () => {
          uploadSoundCalls += 1;
        },
        snoozeActiveAlarm: () => {},
        dismissActiveAlarm: () => {},
        completeActiveAlarm: () => {},
        dismissActiveNotice: () => {},
      },
      setWaterMl: () => {},
      completeMeal: { isPending: false, mutate: () => {} },
    },
  };

  const harness = createTestHarness(MemberMealPlanScreenView, { model });
  let tree = harness.renderTree();
  let text = harness.collectText(tree);

  assert.ok(text.includes("PulseFit Default"), "Should show dynamic PulseFit Default badge");
  assert.ok(!text.includes("Trainer Approved"), "Should not show static Trainer Approved for default plan");
  assert.ok(text.includes("Matched to Shoulders Workout"), "Should show matched workout banner");
  assert.ok(text.includes("0.00 / 3.5 L"), "Should start from real 0.00 L water (no hardcoded 2.25 L)");
  assert.ok(!text.includes("+ +250"), "Should fix double-plus typo on water button");
  assert.ok(!text.includes("WORKOUT FUEL TIMING"), "Should remove cluttered text-wall WORKOUT FUEL TIMING card");
  assert.ok(text.includes("Other Workout Meal Plans (1)"), "Should collapse extra workout library cleanly");
  assert.ok(!text.includes("PulseFit Shoulder & Mobility Fuel"), "Collapsed library should stay closed by default");

  // Food list is hidden by default when app opens; clicking Show food list reveals all foods
  assert.ok(text.includes("Show food list (1)"), "Food list should start collapsed with Show food list toggle");
  assert.ok(!text.includes("Alt: Moong Dal Cheela & Curd (520 kcal)"), "Food rows should stay hidden until user taps Show food list");
  const showFoodListBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Show food list for PulseFit Fuel — Shoulders Workout",
  )[0];
  assert.ok(showFoodListBtn, "Show food list toggle button should render");
  showFoodListBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Hide food list (1)"), "Expanded food list should show Hide food list toggle");
  assert.ok(text.includes("P 42g"), "Should read protein_g from food items once expanded");
  assert.ok(text.includes("Alt: Moong Dal Cheela & Curd (520 kcal)"), "Should preview same-kcal alternative inline");

  // Verify existing FoodIcon SVG component is rendered with concise keyword
  const foodIcons = harness.findNodes(tree, (n) => n.type === "FoodIcon");
  assert.equal(foodIcons.length, 1, "Should render FoodIcon for food row");
  assert.equal(foodIcons[0].props.name, "Oatmeal", "Should normalize dish name to concise FoodIcon keyword");

  // Tap Swap -> replaces food with same-kcal alternative while preserving 520 kcal
  const swapBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Swap Rolled Oats & Whey for same calorie alternative",
  )[0];
  assert.ok(swapBtn, "Same-kcal Swap button should render");
  swapBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Moong Dal Cheela & Curd") && text.includes("2 cheelas"), "Swapping should display same-kcal alternative food and quantity");
  assert.ok(text.includes("520 kcal"), "Swapped alternative should preserve 520 kcal target");
  assert.ok(text.includes("Original: Rolled Oats & Whey"), "Swapped row should show original food reference");

  // Quick Guide for New Members must be completely removed, and Assigned Meals must show workout basis
  assert.ok(!text.includes("Quick Guide for New Members"), "Quick Guide for New Members should be removed");
  assert.ok(text.includes("ASSIGNED MEALS"), "Should display ASSIGNED MEALS section header");
  assert.ok(text.includes("Based on: Shoulders Workout"), "Assigned Meals should show workout type basis");

  // Mark individual meal Done -> reveals collapsed COMPLETED MEALS bar (click Show to view done meals, Hide to collapse)
  const markFoodDoneBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Mark Moong Dal Cheela & Curd done",
  )[0];
  assert.ok(markFoodDoneBtn, "Done button should render on each assigned meal");
  markFoodDoneBtn.props.onPress();
  assert.equal(toggledFoods.length, 1);
  assert.equal(toggledFoods[0].foodKey, "Rolled Oats & Whey");
  assert.equal(toggledFoods[0].done, true);
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("COMPLETED MEALS"), "Marking a meal done should reveal COMPLETED MEALS bar");
  assert.ok(text.includes("Show"), "COMPLETED MEALS should start collapsed with Show pill");
  assert.ok(!text.includes("Moong Dal Cheela & Curd 2 cheelas"), "Done meal stays hidden until user taps Completed Meals");

  // Tap Completed Meals -> expands done meals and displays Hide option
  const showCompletedBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Show completed meals",
  )[0];
  assert.ok(showCompletedBtn, "Clickable Show completed meals header should render");
  showCompletedBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Hide"), "Expanded COMPLETED MEALS should show Hide option");
  assert.ok(text.includes("Moong Dal Cheela & Curd 2 cheelas"), "Done meal should appear once Completed Meals is clicked");

  // Tap Hide -> collapses Completed Meals cleanly, then re-open to test Undo & Delete
  const hideCompletedBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Hide completed meals",
  )[0];
  assert.ok(hideCompletedBtn, "Hide completed meals toggle should render");
  hideCompletedBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(!text.includes("Moong Dal Cheela & Curd 2 cheelas"), "Hiding Completed Meals should collapse done items");

  // Re-open Completed Meals and verify Delete completed meal works
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Show completed meals")[0].props.onPress();
  tree = harness.renderTree();
  const deleteDoneFoodBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete completed meal Moong Dal Cheela & Curd",
  )[0];
  assert.ok(deleteDoneFoodBtn, "Delete button should render on completed individual meal");
  deleteDoneFoodBtn.props.onPress();
  assert.deepEqual(deletedCompletedFoods, ["Rolled Oats & Whey"]);
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(!text.includes("COMPLETED MEALS"), "Deleting the only completed meal should remove it from Completed Meals");

  // Restore removed food back into Assigned Meals for subsequent tests
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Restore removed foods")[0].props.onPress();
  tree = harness.renderTree();

  // Swipe-left action on food row -> deletes food, persists via removeDefaultFood, and allows 1-tap Restore
  const foodDeleteBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete food Moong Dal Cheela & Curd",
  )[0];
  assert.ok(foodDeleteBtn, "Swipe-left Delete food button should exist");
  foodDeleteBtn.props.onPress();
  assert.deepEqual(removedFoods, ["Rolled Oats & Whey"]);
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("1 food removed"), "Should display removed food count banner");
  const restoreFoodsBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Restore removed foods",
  )[0];
  assert.ok(restoreFoodsBtn, "Restore removed foods button should exist");
  restoreFoodsBtn.props.onPress();
  assert.equal(restoreFoodsCalls, 2, "Restore button should call restoreDefaultFoods");
  tree = harness.renderTree();

  // Delete default meal plan (tap Delete button or swipe-left on plan header) -> calls deleteMeal.mutate & shows Restore Default Plan
  const deletePlanBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete PulseFit Fuel — Shoulders Workout",
  )[0];
  assert.ok(deletePlanBtn, "Delete button should render on PulseFit Default meal plan");
  deletePlanBtn.props.onPress();
  assert.equal(deletedPlans.length, 1);
  assert.equal(deletedPlans[0].mealPlanUuid, "pf-def-2026-12-10");
  assert.equal(deletedPlans[0].targetDate, "2026-12-10");
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Default Meal Plan Removed"), "Should confirm default plan removal");
  const restorePlanBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Restore default meal plan",
  )[0];
  assert.ok(restorePlanBtn, "Restore Default Plan button should appear after deleting default plan");
  restorePlanBtn.props.onPress();
  assert.deepEqual(restoredDefaultDates, ["2026-12-10"]);

  // Also test full swipe-left PanResponder release gesture on a food row directly!
  tree = harness.renderTree();
  const swipeableAnimatedViews = harness.findNodes(
    tree,
    (n) => n.type === "AnimatedView" && typeof n.props?._panConfig?.onPanResponderRelease === "function",
  );
  assert.ok(swipeableAnimatedViews.length >= 2, "Should attach PanResponder swipe-left handlers to plan header and food rows");
  swipeableAnimatedViews[1].props._panConfig.onPanResponderRelease({}, { dx: -210, dy: 0, vx: -0.9 });
  assert.equal(removedFoods.length, 2, "Full swipe-left gesture on food row should remove the food item");

  // Restore food item so we can exercise Schedule & Multi-Take Split cleanly
  tree = harness.renderTree();
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Restore removed foods")[0].props.onPress();
  tree = harness.renderTree();

  // Daily Schedule & Reminders panel opens -> switches Water to Alarm, triggers Upload Sound & Test Meal Alert
  const openScheduleBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Show daily schedule and reminders",
  )[0];
  assert.ok(openScheduleBtn, "Collapsible Daily Schedule & Reminders card should render");
  openScheduleBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("Alarm Sound"), "Schedule panel should show Alarm Sound controls");
  assert.ok(text.includes("Upload Sound"), "Schedule panel should include custom Upload Sound button");
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Set water reminders to Alarm")[0].props.onPress();
  assert.equal(reminderPatches.length, 1);
  assert.equal(reminderPatches[0].water_reminder_mode, "alarm");
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Upload custom alarm sound")[0].props.onPress();
  assert.equal(uploadSoundCalls, 1);
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Test meal reminder")[0].props.onPress();
  assert.equal(testMealTriggers, 1);

  // Split food into multiple takes -> tap Split, choose 3x takes, confirm divide
  const splitFoodBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Split Moong Dal Cheela & Curd into multiple takes",
  )[0];
  assert.ok(splitFoodBtn, "Split button should render on food item");
  splitFoodBtn.props.onPress();
  tree = harness.renderTree();
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Split into 3 takes")[0].props.onPress();
  tree = harness.renderTree();
  harness.findNodes(tree, (n) => n.props?.accessibilityLabel === "Confirm split Rolled Oats & Whey")[0].props.onPress();
  assert.equal(splitCalls.length, 1);
  assert.equal(splitCalls[0].parts, 3);
  assert.equal(splitCalls[0].times.length, 3);
  tree = harness.renderTree();

  // Completing the meal plan moves it cleanly into COMPLETED MEALS, where user can Show/Hide and Delete it
  const completePlanBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Mark PulseFit Fuel — Shoulders Workout complete",
  )[0];
  assert.ok(completePlanBtn, "Complete plan button should exist");
  completePlanBtn.props.onPress();
  tree = harness.renderTree();
  text = harness.collectText(tree);
  assert.ok(text.includes("COMPLETED MEALS"), "Completing the plan should show it under COMPLETED MEALS");
  assert.ok(text.includes("All assigned meals completed for today!"), "Assigned section should show all done state");
  // Expand if collapsed, then Delete completed plan
  const openCompletedAgain = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Show completed meals",
  )[0];
  if (openCompletedAgain) {
    openCompletedAgain.props.onPress();
    tree = harness.renderTree();
  }
  const deleteCompletedPlanBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete completed plan PulseFit Fuel — Shoulders Workout",
  )[0];
  assert.ok(deleteCompletedPlanBtn, "Delete button should render on completed meal plan");
  deleteCompletedPlanBtn.props.onPress();
  assert.equal(deletedCompletedPlans.length, 1);
  assert.equal(deletedCompletedPlans[0].mealPlanUuid, "pf-def-2026-12-10");
  assert.equal(deletedCompletedPlans[0].targetDate, "2026-12-10");

  // Date-wise day pill click
  const sunPill = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Select Sunday Dec 13",
  )[0];
  assert.ok(sunPill, "Sunday date pill should render");
  sunPill.props.onPress();
  assert.deepEqual(selectedDates, ["2026-12-13"]);

  // Persisted +250 ml water and +100 kcal adjustments
  const addWaterBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Add 250 ml Glass",
  )[0];
  addWaterBtn.props.onPress();
  assert.deepEqual(waterDeltas, [250]);

  const addCalBtn = harness.findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Add 100 kilocalories",
  )[0];
  addCalBtn.props.onPress();
  assert.deepEqual(calorieDeltas, [100]);

  // Empty meal plan must never produce NaN% bar width
  const emptyHarness = createTestHarness(MemberMealPlanScreenView, {
    model: {
      kind: "view1",
      props: {
        query: { isLoading: false, data: [] },
        setWaterMl: () => {},
        completeMeal: { isPending: false, mutate: () => {} },
      },
    },
  });
  const emptyTreeJson = JSON.stringify(emptyHarness.renderTree());
  assert.ok(!emptyTreeJson.includes("NaN%"), "Empty nutrition state must never produce NaN% widths");
});

test("13. Member Nutrition distinguishes Assigned by Trainer vs Default PulseFit and Trainer Panel exposes delete actions", () => {
  const { MemberMealPlanScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/member/MemberMealPlanScreen.tsx"),
  );
  const navMock = {
    "@react-navigation/native": {
      useRoute: () => ({ params: {} }),
      useNavigation: () => ({ navigate: () => {}, canGoBack: () => false, goBack: () => {} }),
    },
    "../../hooks/useResponsiveLayout": {
      useResponsiveLayout: () => ({ width: 390, height: 844, isCompact: true, horizontalPadding: 16 }),
    },
    "../../styles/screens/saas/DietPlansScreen.styles": {
      createStyles: () => new Proxy({}, { get: () => ({}) }),
      createSharedStyles: () => new Proxy({}, { get: () => ({}) }),
    },
    "../../components/Screen": {
      Screen: createHostComponent("Screen"),
    },
    "../../components/AdaptiveGlassSurface": {
      AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface"),
    },
    "../../components/SegmentedControl": {
      SegmentedControl: createHostComponent("SegmentedControl"),
    },
    "../../components/DataState": {
      DataState: createHostComponent("DataState"),
    },
    "../../../../theme/AppThemeProvider": {
      useAppTheme: () => ({
        isDark: true,
        colors: {
          background: "#000000",
          surface: "#1C1C1E",
          ink: "#FFFFFF",
          textSecondary: "#F2F2F7",
          border: "#1C1C1E",
          primary: "#E91E63",
          success: "#34C759",
        },
      }),
    },
    "../../../../utils/formatters": {
      formatDate: (v) => String(v || ""),
      initials: (v) => String(v || "U").slice(0, 2).toUpperCase(),
    },
    "../../../../../assets/images/diet-plan-bowls.png": 1,
    "../../../assets/images/diet-plan-bowls.png": 1,
    "../../../../assets/images/diet-plan-bowls.png": 1,
  };
  const { DietPlansScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/saas/DietPlansScreen.tsx"),
    navMock,
  );
  const { TrainerDashboardScreenView } = compileTsxFile(
    path.join(mobileDir, "screens/saas/TrainerDashboardScreen.tsx"),
    navMock,
  );

  // 1. Trainer-assigned meal plan clearly shows "Assigned by Trainer" + trainer name
  const trainerMeal = {
    meal_plan_uuid: "trainer-plan-1",
    meal_plan_name: "Coach Rohit Lean Gain",
    category: "Muscle Gain",
    calories_per_day: 2500,
    trainer_name: "Coach Rohit",
    is_default_plan: false,
    meal_source: "trainer",
    matched_workout_title: "Chest Strength",
    meals: [
      { food_id: "TR-1", meal_type: "Breakfast", food_name: "Egg Whites & Oats", calories: 520, protein_g: 42, carbs_g: 50, fat_g: 10 },
    ],
    completion_status: "not_started",
  };
  const trainerDaySummary = {
    date: "2026-12-13",
    day_name: "Sunday",
    date_label: "Dec 13",
    is_today: true,
    meal_source: "trainer",
    is_default_plan: false,
    assigned_trainer_name: "Coach Rohit",
    plan_source_label: "Assigned by Trainer (Coach Rohit)",
    plan_source_description: "Assigned by Coach Rohit for Sunday (Dec 13). PulseFit default plans are replaced while this trainer plan is active.",
    matched_workout_title: "Chest Strength",
    matched_workout_source: "trainer",
    matched_workout_profile: "Strength",
    is_rest_day: false,
    base_target_kcal: 2500,
    active_burn_kcal: 0,
    effective_burn_kcal: 0,
    total_target_kcal: 2500,
    food_logged_kcal: 0,
    remaining_kcal: 2500,
    target_protein_g: 190,
    target_carbs_g: 250,
    target_fat_g: 70,
    logged_protein_g: 0,
    logged_carbs_g: 0,
    logged_fat_g: 0,
    macro_target_locked: false,
    water_logged_ml: 0,
    water_target_ml: 3000,
    plans: [trainerMeal],
    weekly_schedule: [],
  };
  const trainerHarness = createTestHarness(MemberMealPlanScreenView, {
    model: {
      kind: "view1",
      props: {
        query: { isLoading: false, data: [trainerMeal] },
        nutritionDay: trainerDaySummary,
        setWaterMl: () => {},
        completeMeal: { isPending: false, mutate: () => {} },
      },
    },
  });
  const trainerText = trainerHarness.collectText(trainerHarness.renderTree());
  assert.ok(trainerText.includes("Assigned by Trainer"), "Should clearly display Assigned by Trainer badge");
  assert.ok(trainerText.includes("Assigned by Coach Rohit"), "Should display trainer attribution on card");
  assert.ok(!trainerText.includes("PulseFit Default"), "Must not show PulseFit Default when trainer plan is active");
  assert.ok(!trainerText.includes("Assigned automatically by PulseFit"), "Should not render verbose default assignment banner");

  // 2. Dismissed default with no trainer plan shows "No Active Plan" instead of misleading "Personal Plan"
  const noneHarness = createTestHarness(MemberMealPlanScreenView, {
    model: {
      kind: "view1",
      props: {
        query: { isLoading: false, data: [] },
        nutritionDay: {
          ...trainerDaySummary,
          meal_source: "none",
          is_default_plan: false,
          assigned_trainer_name: null,
          plan_source_label: "No Active Meal Plan",
          plan_source_description: "No trainer meal plan is assigned, and the PulseFit default plan was removed for this day.",
          default_plan_dismissed: true,
          plans: [],
        },
        setWaterMl: () => {},
        completeMeal: { isPending: false, mutate: () => {} },
      },
    },
  });
  const noneText = noneHarness.collectText(noneHarness.renderTree());
  assert.ok(noneText.includes("No Active Plan"), "Dismissed state should display No Active Plan");
  assert.ok(!noneText.includes("Personal Plan"), "Dismissed state must not display misleading Personal Plan");

  // 3. Trainer DietPlansScreenView exposes single-plan Delete AND bulk Delete All for member
  const deletedSingle = [];
  const deletedAll = [];
  const mockDietPlan = {
    id: "diet-1",
    title: "Coach Rohit Lean Gain",
    category: "Muscle Gain",
    calories_per_day: 2500,
    member_id: "mem-1",
    member_name: "Aarav Sharma",
    trainer_name: "Coach Rohit",
    is_active: true,
    meals: [{ meal_type: "Breakfast", food_name: "Oats" }],
  };
  const dietHarness = createTestHarness(DietPlansScreenView, {
    model: {
      kind: "view2",
      props: {
        styles: {},
        colors: {
          background: "#000000",
          surface: "#1C1C1E",
          surfaceElevated: "#1C1C1E",
          ink: "#FFFFFF",
          textSecondary: "#F2F2F7",
          textPlaceholder: "#F2F2F7",
          border: "#1C1C1E",
          primary: "#E91E63",
          success: "#34C759",
        },
        navigation: { canGoBack: () => false, goBack: () => {} },
        setEditRecordId: () => {},
        setFormModalOpen: () => {},
        setCreateRequest: () => {},
        plans: [mockDietPlan],
        assignedMembersWithPlans: [{ memberId: "mem-1", memberName: "Aarav Sharma", planCount: 2 }],
        search: "",
        setSearch: () => {},
        activeOnly: true,
        setActiveOnly: () => {},
        ascending: true,
        setAscending: () => {},
        category: "All Plans",
        setCategory: () => {},
        listQuery: { isLoading: false, isFetching: false, data: [mockDietPlan], refetch: () => {} },
        formModalOpen: false,
        editRecordId: null,
        createRequest: 0,
        planCategory: () => "Muscle Gain",
        deleteMutation: { isPending: false },
        deleteMemberPlansMutation: { isPending: false },
        deletingPlanId: null,
        deletingMemberId: null,
        confirmDeletePlan: (plan) => deletedSingle.push(plan.id),
        confirmDeleteAllForMember: (memberId, memberName) => deletedAll.push({ memberId, memberName }),
      },
    },
  });
  const dietTree = dietHarness.renderTree();
  const singleDeleteBtn = dietHarness.findNodes(
    dietTree,
    (n) => n.props?.accessibilityLabel === "Delete Coach Rohit Lean Gain",
  )[0];
  assert.ok(singleDeleteBtn, "Diet plan card should render a Delete button");
  singleDeleteBtn.props.onPress();
  assert.deepEqual(deletedSingle, ["diet-1"]);

  const bulkDeleteBtn = dietHarness.findNodes(
    dietTree,
    (n) => n.props?.accessibilityLabel === "Delete all diet plans for Aarav Sharma",
  )[0];
  assert.ok(bulkDeleteBtn, "DietPlansScreen should render Delete All for assigned member");
  bulkDeleteBtn.props.onPress();
  assert.deepEqual(deletedAll, [{ memberId: "mem-1", memberName: "Aarav Sharma" }]);

  // 4. TrainerDashboardScreenView exposes Delete button on Nutrition diet rows
  const dashboardDeleted = [];
  const dashHarness = createTestHarness(TrainerDashboardScreenView, {
    model: {
      kind: "view1",
      props: {
        search: "",
        setSearch: () => {},
        isRefreshing: false,
        membersQuery: { isLoading: false, error: null, refetch: () => {} },
        workoutsQuery: { isLoading: false, error: null, refetch: () => {} },
        dietsQuery: { isLoading: false, error: null, refetch: () => {} },
        attendanceQuery: { isLoading: false, error: null, refetch: () => {} },
        styles: {},
        assignedMemberCount: 1,
        activeMemberCount: 1,
        workoutPlanCount: 0,
        dietPlanCount: 1,
        todayAttendance: 0,
        completedSessions: 0,
        navigation: { navigate: () => {} },
        assignedMembers: [],
        workoutPlans: [],
        dietPlans: [mockDietPlan],
        attendanceRecords: [],
        deletingDietId: null,
        deleteDietPending: false,
        confirmDeleteDietPlan: (plan) => dashboardDeleted.push(plan.id),
      },
    },
  });
  let dashTree = dashHarness.renderTree();
  const nutritionSegment = dashHarness.findNodes(
    dashTree,
    (n) => typeof n.props?.onChange === "function" && Array.isArray(n.props?.options) && n.props.options.includes("Nutrition"),
  )[0];
  assert.ok(nutritionSegment, "TrainerDashboard should render Nutrition segmented control");
  nutritionSegment.props.onChange("Nutrition");
  dashTree = dashHarness.renderTree();
  const dashDeleteBtn = dashHarness.findNodes(
    dashTree,
    (n) => n.props?.accessibilityLabel === "Delete Coach Rohit Lean Gain",
  )[0];
  assert.ok(dashDeleteBtn, "TrainerDashboard Nutrition row should render Delete button");
  dashDeleteBtn.props.onPress();
  assert.deepEqual(dashboardDeleted, ["diet-1"]);
});
