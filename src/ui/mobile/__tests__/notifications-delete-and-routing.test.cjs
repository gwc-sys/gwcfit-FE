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

const routingMod = compileTs(path.join(srcDir, "utils/notificationRouting.ts"), () => ({}));
const colorsMod = compileTs(path.join(srcDir, "theme/colors.ts"), () => ({}));

test("resolveMemberNotificationTarget routes every notification category to the exact member page", () => {
  const mealTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "meal_reminder", title: "Lunch time!", body: "You have 650 kcal remaining", payload: {} },
    "web",
  );
  assert.equal(mealTarget.route, "MemberMealPlan");

  const waterTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "water_reminder", title: "Hydration Reminder", body: "Drink 250 ml water", payload: {} },
    "ios",
  );
  assert.equal(waterTarget.route, "MemberMealPlan");

  const workoutTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "workout", title: "Great workout!", body: "You burned 420 kcal", payload: {} },
    "web",
  );
  assert.equal(workoutTarget.route, "MemberWorkout");

  const membershipTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "membership_expiry", title: "Membership expiring soon", body: "Renew your plan", payload: {} },
    "web",
  );
  assert.equal(membershipTarget.route, "MemberMembership");

  const attendanceTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "attendance", title: "Check-in confirmed", body: "Checked in at gym floor", payload: {} },
    "web",
  );
  assert.equal(attendanceTarget.route, "AppTabs");
  assert.equal(attendanceTarget.params.screen, "MemberAttendance");

  const trainerTarget = routingMod.resolveMemberNotificationTarget(
    { notification_type: "trainer", title: "New Coach Message", body: "Your trainer updated your notes", payload: {} },
    "web",
  );
  assert.equal(trainerTarget.route, "MemberTrainer");

  const progressWeb = routingMod.resolveMemberNotificationTarget(
    { notification_type: "progress", title: "Weight Log Saved", body: "Your BMI improved", payload: {} },
    "web",
  );
  assert.equal(progressWeb.route, "AppTabs");
  assert.equal(progressWeb.params.screen, "MemberProgress");

  const progressMobile = routingMod.resolveMemberNotificationTarget(
    { notification_type: "progress", title: "Weight Log Saved", body: "Your BMI improved", payload: {} },
    "ios",
  );
  assert.equal(progressMobile.route, "MemberProgress");
});

test("resolveStaffNotificationTarget infers permitted routes for Owner and Trainer notifications", () => {
  const ownerPerms = new Set(["manage_payments", "manage_members", "manage_workouts", "manage_diet_plans", "manage_attendance", "manage_reports"]);
  const hasOwnerPerm = (p) => ownerPerms.has(p);

  const payTarget = routingMod.resolveStaffNotificationTarget(
    { route: null, category: "billing", title: "Payment Received", body: "Invoice paid", resource_id: null },
    "gym_owner",
    hasOwnerPerm,
  );
  assert.equal(payTarget.route, "Payments");

  const trainerPerms = new Set(["manage_workouts", "manage_diet_plans", "manage_attendance"]);
  const hasTrainerPerm = (p) => trainerPerms.has(p);

  const blockedPay = routingMod.resolveStaffNotificationTarget(
    { route: "Payments", category: "billing", title: "Payment Received", body: "Invoice paid", resource_id: null },
    "trainer",
    hasTrainerPerm,
  );
  assert.equal(blockedPay, null, "Trainer must not navigate to Payments");

  const dietTarget = routingMod.resolveStaffNotificationTarget(
    { route: null, category: "nutrition", title: "Client Diet Update", body: "Meal plan completed", resource_id: null },
    "trainer",
    hasTrainerPerm,
  );
  assert.equal(dietTarget.route, "DietPlans");
});

test("Web MemberNotificationsScreenView supports single delete, multi-select delete, and click-to-open related window", () => {
  const runner = createHookRunner();
  const rn = {
    View: createHostComponent("View"),
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    Pressable: createHostComponent("Pressable"),
    ScrollView: createHostComponent("ScrollView"),
    Switch: createHostComponent("Switch"),
    StyleSheet: { create: (s) => s },
  };
  const navCalls = [];
  const webMod = compileTs(
    path.join(uiDir, "web/pages/member/MemberNotificationsScreenView.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "@react-navigation/native") {
        return { useNavigation: () => ({ navigate: (r, p) => navCalls.push({ r, p }), goBack: () => {} }) };
      }
      if (id.includes("theme/colors")) return colorsMod;
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false }) };
      }
      if (id.includes("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { id: "u1", full_name: "Mahesh" } }) };
      if (id.includes("notificationRouting")) return routingMod;
      return {};
    },
  );

  const id1 = "11111111-1111-4111-8111-111111111111";
  const id2 = "22222222-2222-4222-8222-222222222222";
  const id3 = "33333333-3333-4333-8333-333333333333";

  const dismissed = [];
  const bulkDeleted = [];
  const clearedAll = [];
  const opened = [];
  const markedRead = [];

  const nowIso = new Date().toISOString();
  const model = {
    kind: "view1",
    props: {
      unreadOnly: false,
      setUnreadOnly: () => {},
      query: {
        data: [
          { notification_uuid: id1, title: "Lunch Reminder", body: "Time for your meal", notification_type: "meal_reminder", status: "unread", created_at: nowIso, payload: {} },
          { notification_uuid: id2, title: "Membership Renewal", body: "Plan expires in 5 days", notification_type: "membership_expiry", status: "unread", created_at: nowIso, payload: {} },
          { notification_uuid: id3, title: "Workout Complete", body: "You burned 400 kcal", notification_type: "workout", status: "read", created_at: nowIso, payload: {} },
        ],
      },
      markRead: { mutate: (id) => markedRead.push(id) },
      markAllRead: { mutate: () => {} },
      dismissNotification: { mutate: (id) => dismissed.push(id), isPending: false },
      deleteSelected: { mutate: (ids) => bulkDeleted.push(ids), isPending: false },
      clearAll: { mutate: () => clearedAll.push(true), isPending: false },
      resolveTarget: (n) => routingMod.resolveMemberNotificationTarget(n, "web"),
      openNotification: (n) => {
        opened.push({ id: n.notification_uuid, target: routingMod.resolveMemberNotificationTarget(n, "web").route });
      },
    },
  };

  let tree = renderTree(runner.run(() => webMod.MemberNotificationsScreenView({ model })));

  // 1. Clicking notification opens related window (Nutrition & Meals)
  const openMealBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Open Lunch Reminder (Nutrition & Meals)",
  )[0];
  assert.ok(openMealBtn, "Clicking a notification card must be enabled with target label");
  openMealBtn.props.onPress();
  assert.equal(opened.length, 1);
  assert.equal(opened[0].target, "MemberMealPlan");

  // 2. Single Delete deletes ONLY that 1 notification — never Clear All
  const singleDeleteBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete Workout Complete",
  )[0];
  assert.ok(singleDeleteBtn, "Single Delete button must exist on every notification card");
  singleDeleteBtn.props.onPress();
  assert.deepEqual(dismissed, [id3]);
  assert.equal(clearedAll.length, 0, "Single delete must never trigger Clear All");

  // 3. Multi-select mode selects 2 notifications and deletes ONLY those 2 via deleteSelected
  tree = renderTree(runner.run(() => webMod.MemberNotificationsScreenView({ model })));
  const selectModeBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Select notifications",
  )[0];
  assert.ok(selectModeBtn, "Select mode toggle must exist");
  selectModeBtn.props.onPress();
  tree = renderTree(runner.run(() => webMod.MemberNotificationsScreenView({ model })));

  const check1 = findNodes(tree, (n) => n.props?.accessibilityLabel === "Select Lunch Reminder")[0];
  const check2 = findNodes(tree, (n) => n.props?.accessibilityLabel === "Select Membership Renewal")[0];
  assert.ok(check1 && check2, "Checkboxes must be selectable in Select mode");
  check1.props.onPress();
  tree = renderTree(runner.run(() => webMod.MemberNotificationsScreenView({ model })));
  const check2After = findNodes(tree, (n) => n.props?.accessibilityLabel === "Select Membership Renewal")[0];
  check2After.props.onPress();
  tree = renderTree(runner.run(() => webMod.MemberNotificationsScreenView({ model })));

  const deleteSelectedBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete selected (2)",
  )[0];
  assert.ok(deleteSelectedBtn, "Delete Selected (2) button must show exact selected count");
  deleteSelectedBtn.props.onPress();
  assert.equal(bulkDeleted.length, 1);
  assert.equal(bulkDeleted[0].length, 2);
  assert.ok(bulkDeleted[0].includes(id1) && bulkDeleted[0].includes(id2));
  assert.equal(clearedAll.length, 0, "Multi-select delete must never trigger Clear All");
});

test("Mobile MemberNotificationsScreenView exposes single delete, multi-select delete, and tap-to-open routing", () => {
  const mobileSource = fs.readFileSync(
    path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"),
    "utf8",
  );
  const start = mobileSource.indexOf("export function MemberNotificationsScreenView");
  const end = mobileSource.indexOf("export function MemberGoalsScreenView", start);
  const section = mobileSource.slice(start, end);

  assert.ok(section.includes("Select notifications"), "Mobile must expose Select mode toggle");
  assert.ok(section.includes("Delete selected ("), "Mobile must expose Delete Selected (N) bulk button");
  assert.ok(section.includes("accessibilityLabel={`Delete ${item.title}`}"), "Mobile must expose per-card single Delete button");
  assert.ok(section.includes("handleOpenItem(item)"), "Mobile tapping a notification must open related window");
  assert.ok(section.includes("Open ${target.label}"), "Mobile notification card must indicate target screen");
});
