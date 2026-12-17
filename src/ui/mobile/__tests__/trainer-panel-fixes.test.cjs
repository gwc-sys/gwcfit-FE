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

function collectNodes(node, out = []) {
  if (node == null || typeof node === "boolean") return out;
  if (Array.isArray(node)) {
    for (const child of node) collectNodes(child, out);
    return out;
  }
  if (typeof node === "object") {
    out.push(node);
    if (node.props && node.props.children !== undefined) {
      collectNodes(node.props.children, out);
    }
  }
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
  if (typeof node === "object" && node.props && node.props.children !== undefined) {
    collectText(node.props.children, out);
  }
  return out;
}

function readSrc(relPath) {
  return fs.readFileSync(path.join(srcDir, relPath), "utf8");
}

test("Mobile & Web Trainer Bottom Tabs show Clients, Workouts, Diets, Account and never Payments/duplicate Tools", () => {
  const mockRN = {
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }),
  };
  const Tabs = {
    Navigator: createHostComponent("TabsNavigator"),
    Screen: createHostComponent("TabsScreen"),
  };
  const baseRequire = (id) => {
    if (id === "react") return React;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return mockRN;
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id === "@react-navigation/native") return { NavigationContainer: createHostComponent("NavigationContainer") };
    if (id === "@react-navigation/bottom-tabs") return { BottomTabBar: createHostComponent("BottomTabBar") };
    return new Proxy({}, { get: (_t, prop) => createHostComponent(String(prop)) });
  };

  const mobileNav = compileModule(path.join(srcDir, "ui/mobile/navigation/RootNavigator.tsx"), baseRequire);
  const webNav = compileModule(path.join(srcDir, "ui/web/navigation/RootNavigator.tsx"), baseRequire);

  const sharedModel = {
    kind: "view1",
    props: {
      Tabs,
      colors: { primary: "#E91E63", subtle: "#8E8E93", white: "#FFFFFF" },
      styles: { tabBarItem: {}, tabLabel: {}, tabBar: { height: 64 }, activeTab: {} },
      usesDesktopSidebar: false,
      getTabIcon: () => "grid-outline",
      isMember: false,
      isTrainer: true,
      user: { id: "u-1", role: "trainer" },
      canManageMembers: false,
      canManagePayments: false,
      canViewReports: false,
      OwnerMembersScreen: createHostComponent("OwnerMembersScreen"),
      OwnerWorkoutPlansScreen: createHostComponent("OwnerWorkoutPlansScreen"),
      RoleDietPlansScreen: createHostComponent("RoleDietPlansScreen"),
      OwnerReportsScreen: createHostComponent("OwnerReportsScreen"),
      OwnerProfileScreen: createHostComponent("OwnerProfileScreen"),
    },
  };

  const mobileTree = mobileNav.MainTabsView({ model: sharedModel });
  const mobileScreens = collectNodes(mobileTree).filter((n) => n.type?.displayName === "TabsScreen");
  const mobileTitles = mobileScreens.map((s) => s.props.options?.title);
  assert.deepEqual(mobileTitles, ["Today", "Clients", "Workouts", "Diets", "Account"]);
  assert.ok(!mobileTitles.includes("Payments"), "Trainers must never see Payments tab");

  const webTree = webNav.MainTabsView({ model: sharedModel });
  const webScreens = collectNodes(webTree).filter((n) => n.type?.displayName === "TabsScreen");
  const webTitles = webScreens.map((s) => s.props.options?.title ?? s.props.name);
  assert.deepEqual(webTitles, ["Dashboard", "Clients", "Workouts", "Diets", "Account"]);
  assert.equal(webTitles.filter((t) => t === "Tools").length, 0, "No duplicate Tools tabs on narrow web");
});

test("MemberProfileScreen controller grants Trainer read access to assigned client and hides owner-only mutations", () => {
  const queryCalls = [];
  const trainerUser = { id: "t-user", gym_id: "g-1", role: "trainer", full_name: "Coach Lee" };
  const fakeMember = {
    id: "m-1",
    gym_id: "g-1",
    first_name: "Asha",
    last_name: "Patel",
    member_code: "MBR-101",
    status: "active",
    email: "asha@example.com",
    phone: "9876500011",
    trainer_id: "tr-1",
    trainer_name: "Coach Lee",
    membership_plan_name: "Pro Monthly",
    membership_starts_at: "2026-11-01",
    membership_ends_at: "2027-01-01",
  };

  const ctrl = compileModule(path.join(srcDir, "screens/saas/MemberProfileScreen.tsx"), (id) => {
    if (id === "react") return { ...React, useMemo: (fn) => fn(), useState: (v) => [v, () => {}] };
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "@react-navigation/native") {
      return {
        useNavigation: () => ({ navigate: () => {}, goBack: () => {} }),
        useRoute: () => ({ name: "MemberProfile", params: { memberId: "m-1" } }),
      };
    }
    if (id === "@tanstack/react-query") {
      return {
        useQuery: (opts) => {
          queryCalls.push(opts);
          return { data: opts.enabled ? fakeMember : undefined, isLoading: false, error: null };
        },
      };
    }
    if (id === "../../store/useAuthStore") {
      const state = {
        user: trainerUser,
        hasPermission: (p) => ["manage_attendance", "manage_workouts", "manage_diet_plans", "view_own_profile"].includes(p),
      };
      return { useAuthStore: (sel) => sel(state) };
    }
    if (id === "../../theme/AppThemeProvider") return { useAppTheme: () => ({ colors: {} }) };
    if (id === "./MemberProfileScreen.styles") return { createStyles: () => ({}) };
    if (id === "./MemberProfileScreen.presentation") return { MemberProfileScreenView: () => null, MemberProfileBodyView: () => null, DetailView: () => null };
    if (id === "../../hooks/useRbac") return { useMyMemberProfile: () => ({ data: undefined, isLoading: false, error: null }), useUpdateMember: () => ({ mutate: () => {} }) };
    if (id === "../../services/api/members") return { membersApi: { get: async () => fakeMember } };
    if (id === "../../services/api/operations") return { trainersApi: { list: async () => [] } };
    if (id === "../../utils/formatters") return { getMembershipState: () => ({ label: "Active", tone: "success" }) };
    return {};
  });

  const model = ctrl.useMemberProfileScreenPresentation();
  assert.equal(model.kind, "view2", "Trainer must NOT receive AccessDenied (view1)");
  assert.equal(model.props.isTrainer, true);
  assert.equal(model.props.canManageMembers, false);
  assert.equal(model.props.canManagePayments, false);
  assert.equal(model.props.member.id, "m-1");
  assert.equal(queryCalls[0].enabled, true, "membersApi.get must be enabled for trainers");
});

test("SettingsScreen controller disables owner-only queries for Trainers and enables trainer self-profile + feedback queries", () => {
  const registeredQueries = [];
  const trainerUser = { id: "t-user", gym_id: "g-1", role: "trainer", full_name: "Coach Lee", email: "coach@example.com" };

  const settingsMod = compileModule(path.join(srcDir, "screens/saas/SettingsScreen.tsx"), (id) => {
    if (id === "react") return { ...React, useMemo: (fn) => fn() };
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "@react-navigation/native") {
      return { useNavigation: () => ({ navigate: () => {} }), useRoute: () => ({ params: {} }) };
    }
    if (id === "react-hook-form") {
      return { useForm: () => ({ control: {}, handleSubmit: (fn) => fn, reset: () => {}, setError: () => {}, formState: { errors: {} } }) };
    }
    if (id === "@tanstack/react-query") {
      return {
        useQuery: (opts) => {
          registeredQueries.push(opts);
          return { data: undefined, isLoading: false, error: null };
        },
        useMutation: () => ({ mutate: () => {}, isPending: false }),
      };
    }
    if (id === "../../store/useAuthStore") {
      const state = {
        user: trainerUser,
        hasPermission: (p) => ["manage_attendance", "manage_workouts", "manage_diet_plans", "view_own_profile"].includes(p),
      };
      return { useAuthStore: (sel) => sel(state) };
    }
    if (id === "../../theme/AppThemeProvider") {
      return { useAppTheme: () => ({ colors: {}, isDark: true, setColorScheme: () => {}, themeMode: "dark", setThemeMode: () => {} }) };
    }
    if (id === "../../hooks/useAuthActions") return { useChangePassword: () => ({ mutate: () => {} }), useLogout: () => ({ mutate: () => {} }) };
    if (id === "../../hooks/useOperations") return { useMyGym: () => ({ data: { name: "Iron Peak" } }), useUpdateMyGym: () => ({ mutate: () => {} }) };
    if (id === "./SettingsScreen.styles") return { createSimpleSettingsStyles: () => ({}), createClubSettingsStyles: () => ({}) };
    if (id === "./SettingsScreen.presentation") return { GymOwnerSettingsScreenView: () => null, OwnerSettingsHubView: () => null };
    return new Proxy({}, { get: () => new Proxy({}, { get: () => async () => ({}) }) });
  });

  const model = settingsMod.useOwnerSettingsHubPresentation();
  assert.equal(model.props.isTrainer, true);
  assert.equal(model.props.canConfigureGym, false);
  assert.equal(model.props.canManagePayments, false);

  const byKey = (prefix) => registeredQueries.find((q) => JSON.stringify(q.queryKey).includes(prefix));
  assert.equal(byKey("subscription").enabled, false, "Trainers must NOT query owner subscription");
  assert.equal(byKey("support-tickets").enabled, false, "Trainers must NOT query owner support tickets");
  assert.equal(byKey("checkout-settings").enabled, false, "Trainers must NOT query owner checkout settings");
  assert.equal(byKey("platform-plans").enabled, false, "Trainers must NOT query owner platform plans");
  assert.equal(byKey('"trainer","me","t-user"').enabled, true, "Trainers must load GET /trainers/me");
  assert.equal(byKey('"trainer","me","feedback"').enabled, true, "Trainers must load GET /trainers/me/feedback");
});

test("ProfileScreen routes Trainers to dedicated TrainerAccountHub (mobile & web) instead of Owner Settings Hub", () => {
  const mobileProfile = compileModule(path.join(srcDir, "ui/mobile/screens/saas/ProfileScreen.tsx"), (id) => {
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "./OwnerSettingsComprehensiveHub") return { OwnerSettingsComprehensiveHub: createHostComponent("OwnerSettingsComprehensiveHub") };
    if (id === "./TrainerAccountHub") return { TrainerAccountHub: createHostComponent("TrainerAccountHub") };
    return {};
  });
  const webProfile = compileModule(path.join(srcDir, "ui/web/pages/saas/ProfileScreen.tsx"), (id) => {
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "./OwnerSettingsWebHub") return { OwnerSettingsWebHub: createHostComponent("OwnerSettingsWebHub") };
    if (id === "./TrainerAccountWebHub") return { TrainerAccountWebHub: createHostComponent("TrainerAccountWebHub") };
    return {};
  });

  const trainerModel = { kind: "view1", props: { isTrainer: true } };
  const ownerModel = { kind: "view1", props: { isTrainer: false } };

  assert.equal(mobileProfile.ProfileScreenView({ model: trainerModel }).type.displayName, "TrainerAccountHub");
  assert.equal(mobileProfile.ProfileScreenView({ model: ownerModel }).type.displayName, "OwnerSettingsComprehensiveHub");
  assert.equal(webProfile.ProfileScreenView({ model: trainerModel }).type.displayName, "TrainerAccountWebHub");
  assert.equal(webProfile.ProfileScreenView({ model: ownerModel }).type.displayName, "OwnerSettingsWebHub");
});

test("All Trainer & Settings screens have ZERO hardcoded mock/default data, placeholders, or unauthorized links", () => {
  const layoutCtrl = readSrc("components/dashboard/PulseDashboardLayout.tsx");
  assert.ok(!layoutCtrl.includes("John Trainer"), "Removed John Trainer fallback");
  const trainerNavBlock = layoutCtrl.slice(layoutCtrl.indexOf("const trainerNavItems"), layoutCtrl.indexOf("const ownerNavItems"));
  assert.ok(trainerNavBlock.includes('label: "Clients"'));
  assert.ok(trainerNavBlock.includes('label: "Workouts"'));
  assert.ok(trainerNavBlock.includes('label: "Diets"'));
  assert.ok(trainerNavBlock.includes('label: "Attendance"'));
  assert.ok(trainerNavBlock.includes('label: "Account"'));
  assert.ok(!trainerNavBlock.includes("Reports"), "Trainer sidebar must not show Reports");
  assert.ok(!trainerNavBlock.includes("FeaturePlaceholder"), "Trainer sidebar must not show Goals placeholder");

  const mobileDash = readSrc("ui/mobile/screens/saas/TrainerDashboardScreen.tsx");
  const webDash = readSrc("ui/web/pages/saas/TrainerDashboardScreen.tsx");
  for (const [name, content] of [["Mobile TrainerDashboard", mobileDash], ["Web TrainerDashboard", webDash]]) {
    assert.ok(!content.includes("FeaturePlaceholder"), `${name} must not have placeholder quick actions`);
    assert.ok(!content.includes('"Reports"'), `${name} must not link to unauthorized Reports`);
    assert.ok(!content.includes('"AddMember"'), `${name} must not link to unauthorized AddMember`);
    assert.ok(!content.includes("+4 this week"), `${name} must not contain hardcoded fake KPI trends`);
    assert.ok(!content.includes("80% present"), `${name} must not contain hardcoded fake attendance trends`);
  }

  const mobileSettings = readSrc("ui/mobile/screens/saas/OwnerSettingsComprehensiveHub.tsx");
  const webSettings = readSrc("ui/web/pages/saas/OwnerSettingsWebHub.tsx");
  for (const [name, content] of [["Mobile SettingsHub", mobileSettings], ["Web SettingsHub", webSettings]]) {
    for (const forbidden of ["Pulsefit Trial", "PulseFit Trial", "raskar.gwc@gmail.com", "9021329710", "ZD Fitness", "ZD fitness", "27AABCZ1234F1Z5", "5EA3EA", "2026-11-24", '"1 Ticket"']) {
      assert.ok(!content.includes(forbidden), `${name} must not contain hardcoded mock data: ${forbidden}`);
    }
  }

  const crudPanel = readSrc("features/operations/ResourceCrudPanel.tsx");
  assert.ok(crudPanel.includes('config.key === "workout-plans"'), "ResourceCrudPanel auto-assigns trainer for workouts");
  assert.ok(crudPanel.includes('config.key === "attendance"'), "ResourceCrudPanel auto-assigns trainer for attendance");
  assert.ok(!crudPanel.includes('field.name === "calories_per_day"'), "Trainers can customize diet calories_per_day");

  const mobileWorkouts = readSrc("ui/mobile/screens/saas/WorkoutPlansScreen.tsx");
  assert.ok(mobileWorkouts.includes("<ResourceCrudPanel"), "Mobile WorkoutPlansScreen uses full ResourceCrudPanel form");
  assert.ok(!mobileWorkouts.includes('"100%"'), "No hardcoded 100% Completion Ratio");
  assert.ok(!mobileWorkouts.includes('"m-1"'), "No hardcoded dummy member_id fallback");
  assert.ok(!mobileWorkouts.includes("ZD Fitness"), "No hardcoded gym name fallback");

  const webWorkouts = readSrc("ui/web/pages/saas/WorkoutPlansScreen.tsx");
  assert.ok(!webWorkouts.includes("useQuery("), "Web WorkoutPlansScreen respects Dual-UI Isolation (no useQuery)");

  const mobileDiets = readSrc("ui/mobile/screens/saas/DietPlansScreen.tsx");
  const webDiets = readSrc("ui/web/pages/saas/DietPlansScreen.tsx");
  assert.ok(!mobileDiets.includes("Import JSON"), "No stub Import JSON on mobile diets");
  assert.ok(!webDiets.includes("Import JSON"), "No stub Import JSON on web diets");

  const mobileMembers = readSrc("ui/mobile/screens/saas/MemberListScreen.tsx");
  const webMembers = readSrc("ui/web/pages/saas/MemberListScreen.tsx");
  assert.ok(!mobileMembers.includes('"Inactive (0)"'), "No hardcoded Inactive (0) count");
  assert.ok(!mobileMembers.includes("Frozen (0)"), "No hardcoded Frozen (0) count");
  assert.ok(!mobileMembers.includes("Export CSV"), "No stub Export CSV alert");
  assert.ok(!webMembers.includes("Empty State"), "No dev Empty State toggle on web members");

  const mobileAttendance = readSrc("ui/mobile/screens/saas/AttendanceScreen.tsx");
  const webAttendance = readSrc("ui/web/pages/saas/AttendanceScreen.tsx");
  assert.ok(!mobileAttendance.includes("Local USB NFC Reader"), "No fake USB NFC Reader on mobile attendance");
  assert.ok(!mobileAttendance.includes("ZD Fitness"), "No hardcoded gym name on mobile attendance");
  assert.ok(mobileAttendance.includes("p.memberOptions"), "Mobile attendance modal filters by memberOptions");
  assert.ok(mobileAttendance.includes("checkOutMutation"), "Mobile attendance supports real check-out");
  assert.ok(!webAttendance.includes("(1 - 0.72)"), "Web attendance donut uses real activityPercent");
  assert.ok(!webAttendance.includes("All sensors online"), "No static mock sensor status on web attendance");
});
