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

function createNativeMock({ os = "ios" } = {}) {
  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Platform: { OS: os, Version: "26.0", select: (o) => o[os] ?? o.default },
    Pressable: createHostComponent("Pressable"),
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      flatten: (v) => (Array.isArray(v) ? Object.assign({}, ...v.filter(Boolean)) : v || {}),
    },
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

function loadPlanAccessUtil() {
  const expiryMod = compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), () => ({}));
  return compileModule(path.join(srcDir, "utils/planAccess.ts"), (id) => {
    if (id === "./membershipExpiry") return expiryMod;
    throw new Error(`Unexpected require in planAccess.ts: ${id}`);
  });
}

function loadRootNavigatorView(platform) {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: platform === "web" ? "web" : "ios" });
  const navPath =
    platform === "web"
      ? path.join(uiDir, "web/navigation/RootNavigator.tsx")
      : path.join(mobileDir, "navigation/RootNavigator.tsx");

  const mod = compileModule(navPath, (id) => {
    if (id === "react") return runner.runtime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "@react-navigation/native") {
      return { NavigationContainer: createHostComponent("NavigationContainer") };
    }
    if (id === "@react-navigation/bottom-tabs") {
      return { BottomTabBar: createHostComponent("BottomTabBar") };
    }
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    return new Proxy(
      {},
      {
        get: (_, prop) => createHostComponent(String(prop)),
      },
    );
  });

  return { RootNavigatorView: mod.RootNavigatorView, runner };
}

function buildNavModel(overrides = {}) {
  const Stack = {
    Navigator: createHostComponent("StackNavigator"),
    Screen: createHostComponent("StackScreen"),
  };
  return {
    kind: "view1",
    props: {
      navTheme: { colors: { background: "#000000", primary: "#E91E63" } },
      Stack,
      navigationState: "app",
      user: { id: "u-1", role: "member", gym_id: "g-1" },
      isMember: true,
      planAccess: { isRestricted: false, mode: "none", reason: null, disabledModules: [] },
      MemberPlanActivationScreen: createHostComponent("MemberPlanActivationScreen"),
      OwnerPlanActivationScreen: createHostComponent("OwnerPlanActivationScreen"),
      MemberAppTabsScreen: createHostComponent("MemberAppTabsScreen"),
      MemberMembershipLayoutScreen: createHostComponent("MemberMembershipLayoutScreen"),
      MemberWorkoutLayoutScreen: createHostComponent("MemberWorkoutLayoutScreen"),
      MemberWorkoutDetailLayoutScreen: createHostComponent("MemberWorkoutDetailLayoutScreen"),
      MemberExerciseDetailLayoutScreen: createHostComponent("MemberExerciseDetailLayoutScreen"),
      MemberWorkoutSessionLayoutScreen: createHostComponent("MemberWorkoutSessionLayoutScreen"),
      MemberMealPlanLayoutScreen: createHostComponent("MemberMealPlanLayoutScreen"),
      MemberTrainerLayoutScreen: createHostComponent("MemberTrainerLayoutScreen"),
      MemberClassesLayoutScreen: createHostComponent("MemberClassesLayoutScreen"),
      MemberNotificationsLayoutScreen: createHostComponent("MemberNotificationsLayoutScreen"),
      MemberGoalsLayoutScreen: createHostComponent("MemberGoalsLayoutScreen"),
      MemberRewardsLayoutScreen: createHostComponent("MemberRewardsLayoutScreen"),
      MemberSupportLayoutScreen: createHostComponent("MemberSupportLayoutScreen"),
      MemberSettingsLayoutScreen: createHostComponent("MemberSettingsLayoutScreen"),
      MainTabs: createHostComponent("MainTabs"),
      RoleInvitationsScreen: createHostComponent("RoleInvitationsScreen"),
      OwnerInquiriesScreen: createHostComponent("OwnerInquiriesScreen"),
      OwnerStaffScreen: createHostComponent("OwnerStaffScreen"),
      OwnerMembersScreen: createHostComponent("OwnerMembersScreen"),
      OwnerMemberClaimsScreen: createHostComponent("OwnerMemberClaimsScreen"),
      OwnerMemberFormScreen: createHostComponent("OwnerMemberFormScreen"),
      OwnerMemberProfileScreen: createHostComponent("OwnerMemberProfileScreen"),
      OwnerAttendanceScreen: createHostComponent("OwnerAttendanceScreen"),
      OwnerPaymentsScreen: createHostComponent("OwnerPaymentsScreen"),
      OwnerTrainersScreen: createHostComponent("OwnerTrainersScreen"),
      OwnerWorkoutPlansScreen: createHostComponent("OwnerWorkoutPlansScreen"),
      RoleDietPlansScreen: createHostComponent("RoleDietPlansScreen"),
      OwnerReportsScreen: createHostComponent("OwnerReportsScreen"),
      OwnerRatingsFeedbackScreen: createHostComponent("OwnerRatingsFeedbackScreen"),
      RoleNotificationsScreen: createHostComponent("RoleNotificationsScreen"),
      OwnerSettingsScreen: createHostComponent("OwnerSettingsScreen"),
      OwnerProfileScreen: createHostComponent("OwnerProfileScreen"),
      RoleAIWorkoutGeneratorScreen: createHostComponent("RoleAIWorkoutGeneratorScreen"),
      RoleWorkoutPlanScreen: createHostComponent("RoleWorkoutPlanScreen"),
      RoleExerciseDetailScreen: createHostComponent("RoleExerciseDetailScreen"),
      RoleFeaturePlaceholderScreen: createHostComponent("RoleFeaturePlaceholderScreen"),
      ...overrides,
    },
  };
}

// ---------------------------------------------------------------------------
// 1. planAccess.ts unit tests (Member & Owner lock + unlock)
// ---------------------------------------------------------------------------
test("1. planAccess: locks expired Member to activation window and unlocks immediately upon reactivation", () => {
  const { resolvePlanAccessState } = loadPlanAccessUtil();
  const expiredUser = {
    id: "m-1",
    role: "member",
    gym_id: "g-1",
    email: "m@example.com",
    full_name: "Member",
    permissions: [],
    access_restricted: true,
    restriction_reason: "member_plan_expired",
    plan_expiry_date: "2026-12-01",
  };

  // Before membership query loads -> server flag locks member
  const lockedFromServer = resolvePlanAccessState({ user: expiredUser, todayIso: "2026-12-09" });
  assert.equal(lockedFromServer.isRestricted, true);
  assert.equal(lockedFromServer.mode, "member_activation_only");
  assert.equal(lockedFromServer.reason, "member_plan_expired");
  assert.equal(lockedFromServer.disabledModules.length, 5);

  // Even if server user wasn't flagged yet, live expired membership locks immediately
  const lockedFromLive = resolvePlanAccessState({
    user: { ...expiredUser, access_restricted: false, restriction_reason: null },
    memberMembership: { status: "expired", expiry_date: "2026-12-05", days_remaining: 0 },
    todayIso: "2026-12-09",
  });
  assert.equal(lockedFromLive.isRestricted, true);
  assert.equal(lockedFromLive.mode, "member_activation_only");

  // Once member reactivates / resubscribes -> live active membership immediately unlocks!
  const unlockedAfterRenew = resolvePlanAccessState({
    user: expiredUser,
    memberMembership: { status: "active", expiry_date: "2027-01-08", days_remaining: 31 },
    todayIso: "2026-12-09",
  });
  assert.equal(unlockedAfterRenew.isRestricted, false);
  assert.equal(unlockedAfterRenew.mode, "none");
  assert.deepEqual(unlockedAfterRenew.disabledModules, []);

  // Member without assigned expiry date & status="active" is NOT locked
  const unassigned = resolvePlanAccessState({
    user: { ...expiredUser, access_restricted: false, restriction_reason: null },
    memberMembership: { status: "active", expiry_date: null, days_remaining: 0 },
    todayIso: "2026-12-09",
  });
  assert.equal(unassigned.isRestricted, false);
});

test("2. planAccess: locks expired/unpaid Gym Owner to activation window and unlocks upon reactivation", () => {
  const { resolvePlanAccessState } = loadPlanAccessUtil();
  const baseOwner = {
    id: "o-1",
    role: "gym_owner",
    gym_id: "g-1",
    email: "owner@example.com",
    full_name: "Owner",
    permissions: ["configure_gym"],
    access_restricted: true,
    restriction_reason: "gym_plan_expired",
    plan_expiry_date: "2026-12-01",
  };

  const lockedExpired = resolvePlanAccessState({ user: baseOwner });
  assert.equal(lockedExpired.isRestricted, true);
  assert.equal(lockedExpired.mode, "owner_activation_only");
  assert.equal(lockedExpired.reason, "gym_plan_expired");
  assert.equal(lockedExpired.disabledModules.length, 5);

  const lockedUnpaid = resolvePlanAccessState({
    user: { ...baseOwner, restriction_reason: "gym_plan_unpaid" },
  });
  assert.equal(lockedUnpaid.isRestricted, true);
  assert.equal(lockedUnpaid.reason, "gym_plan_unpaid");
  assert.ok(lockedUnpaid.title.includes("Overdue"));

  // Once Super Admin reactivates -> `/auth/me` clears `access_restricted` and subscription becomes active
  const unlocked = resolvePlanAccessState({
    user: { ...baseOwner, access_restricted: false, restriction_reason: null },
    ownerSubscription: { status: "active", current_period_ends_at: "2027-01-15T00:00:00Z" },
    nowMs: Date.parse("2026-12-09T10:00:00Z"),
  });
  assert.equal(unlocked.isRestricted, false);
  assert.equal(unlocked.mode, "none");
});

// ---------------------------------------------------------------------------
// 2. RootNavigatorView (Mobile & Web) lock & unlock enforcement tests
// ---------------------------------------------------------------------------
test("3. Mobile & Web RootNavigator: locks expired Member & Owner strictly to Plan Activation screen, unlocks all screens on reactivation", () => {
  for (const platform of ["mobile", "web"]) {
    const { RootNavigatorView, runner } = loadRootNavigatorView(platform);

    // (a) Expired Member -> ONLY MemberPlanActivation screen exists
    const lockedMemberTree = renderTree(
      runner.run(() =>
        RootNavigatorView({
          model: buildNavModel({
            isMember: true,
            user: { id: "m-1", role: "member" },
            planAccess: { isRestricted: true, mode: "member_activation_only", reason: "member_plan_expired" },
          }),
        }),
      ),
    );
    const lockedMemberScreens = collectNodes(lockedMemberTree, (n) => n.type === "StackScreen").map(
      (n) => n.props.name,
    );
    assert.deepEqual(
      lockedMemberScreens,
      ["MemberPlanActivation"],
      `${platform}: expired member must ONLY have MemberPlanActivation screen`,
    );

    // (b) Reactivated Member -> ALL Member tabs & screens immediately active again
    const activeMemberTree = renderTree(
      runner.run(() =>
        RootNavigatorView({
          model: buildNavModel({
            isMember: true,
            user: { id: "m-1", role: "member" },
            planAccess: { isRestricted: false, mode: "none", reason: null },
          }),
        }),
      ),
    );
    const activeMemberScreens = collectNodes(activeMemberTree, (n) => n.type === "StackScreen").map(
      (n) => n.props.name,
    );
    assert.ok(activeMemberScreens.includes("AppTabs"), `${platform}: reactivated member unlocks AppTabs`);
    assert.ok(activeMemberScreens.includes("MemberWorkout"), `${platform}: reactivated member unlocks MemberWorkout`);
    assert.ok(!activeMemberScreens.includes("MemberPlanActivation"));

    // (c) Expired Gym Owner -> ONLY OwnerPlanActivation screen exists
    const lockedOwnerTree = renderTree(
      runner.run(() =>
        RootNavigatorView({
          model: buildNavModel({
            isMember: false,
            user: { id: "o-1", role: "gym_owner" },
            planAccess: { isRestricted: true, mode: "owner_activation_only", reason: "gym_plan_expired" },
          }),
        }),
      ),
    );
    const lockedOwnerScreens = collectNodes(lockedOwnerTree, (n) => n.type === "StackScreen").map(
      (n) => n.props.name,
    );
    assert.deepEqual(
      lockedOwnerScreens,
      ["OwnerPlanActivation"],
      `${platform}: expired gym owner must ONLY have OwnerPlanActivation screen`,
    );

    // (d) Reactivated Gym Owner -> ALL Owner tabs & operational screens immediately active again
    const activeOwnerTree = renderTree(
      runner.run(() =>
        RootNavigatorView({
          model: buildNavModel({
            isMember: false,
            user: { id: "o-1", role: "gym_owner" },
            planAccess: { isRestricted: false, mode: "none", reason: null },
          }),
        }),
      ),
    );
    const activeOwnerScreens = collectNodes(activeOwnerTree, (n) => n.type === "StackScreen").map(
      (n) => n.props.name,
    );
    assert.ok(activeOwnerScreens.includes("AppTabs"), `${platform}: reactivated owner unlocks AppTabs`);
    assert.ok(activeOwnerScreens.includes("MemberList"), `${platform}: reactivated owner unlocks MemberList`);
    assert.ok(activeOwnerScreens.includes("Attendance"), `${platform}: reactivated owner unlocks Attendance`);
    assert.ok(activeOwnerScreens.includes("Payments"), `${platform}: reactivated owner unlocks Payments`);
    assert.ok(!activeOwnerScreens.includes("OwnerPlanActivation"));
  }
});

// ---------------------------------------------------------------------------
// 3. Activation Windows UI + 8-color & Dual-UI isolation checks
// ---------------------------------------------------------------------------
test("4. MemberPlanActivationScreenView & OwnerPlanActivationScreenView render disabled options, renewal flows & respect invariants", () => {
  const { LOCKED_MEMBER_MODULES, LOCKED_OWNER_MODULES } = loadPlanAccessUtil();
  const rn = createNativeMock({ os: "ios" });
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) =>
    id === "react-native" ? rn : {},
  );
  const expiryMod = compileModule(path.join(srcDir, "utils/membershipExpiry.ts"), () => ({}));
  const formattersMod = compileModule(path.join(srcDir, "utils/formatters.ts"), () => ({}));

  const commonResolve = (id) => {
    if (id === "react") return React;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "react-native-safe-area-context") return { SafeAreaView: createHostComponent("SafeAreaView") };
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.endsWith("AppThemeProvider")) return { useAppTheme: () => ({ isDark: true }) };
    if (id.endsWith("membershipExpiry")) return expiryMod;
    if (id.endsWith("formatters")) return formattersMod;
    if (id.endsWith("NativePressable")) return { Pressable: createHostComponent("Pressable") };
    if (id.endsWith("theme/theme")) return themeMod;
    return {};
  };

  // (a) MemberPlanActivationScreenView (Mobile)
  const { MemberPlanActivationScreenView } = compileModule(
    path.join(mobileDir, "screens/member/MemberPlanActivationScreen.tsx"),
    commonResolve,
  );
  let checkedMember = 0;
  let signedOutMember = 0;
  const memberTree = renderTree(
    MemberPlanActivationScreenView({
      model: {
        kind: "view1",
        props: {
          title: "Membership Plan Expired",
          description: "Renew below to unlock all features.",
          expiryDateIso: "2026-12-01",
          disabledModules: LOCKED_MEMBER_MODULES,
          isCheckingStatus: false,
          statusMessage: null,
          onCheckActivation: () => { checkedMember += 1; },
          onSignOut: () => { signedOutMember += 1; },
          isSigningOut: false,
          MembershipContent: () => React.createElement("WorkingMembershipPage", {}, "Plan Catalog Ready"),
        },
      },
    }),
  );
  const memberTexts = collectText(memberTree);
  assert.ok(memberTexts.includes("MEMBERSHIP ACTIVATION ONLY"));
  assert.ok(memberTexts.includes("Plan Catalog Ready"), "Working Membership activation content must mount");
  const disabledMemberChips = collectNodes(memberTree, (n) => n.props?.accessibilityState?.disabled === true);
  assert.equal(disabledMemberChips.length, 5, "All 5 disabled member options must render disabled");

  collectNodes(memberTree, (n) => n.props?.accessibilityLabel === "Check Activation Status")[0].props.onPress();
  collectNodes(memberTree, (n) => n.props?.accessibilityLabel === "Sign Out")[0].props.onPress();
  assert.equal(checkedMember, 1);
  assert.equal(signedOutMember, 1);

  // (b) OwnerPlanActivationScreenView (Mobile)
  const { OwnerPlanActivationScreenView } = compileModule(
    path.join(mobileDir, "screens/saas/OwnerPlanActivationScreen.tsx"),
    commonResolve,
  );
  let selectedPlan = "plan-1";
  let submitted = 0;
  let checkedOwner = 0;
  const ownerTree = renderTree(
    OwnerPlanActivationScreenView({
      model: {
        kind: "view1",
        props: {
          user: { gym_name: "Apex Pulse Gym" },
          gym: { name: "Apex Pulse Gym" },
          subscription: {
            plan_name: "Pro Club",
            status: "expired",
            current_period_ends_at: "2026-12-01T00:00:00Z",
            dues_cents: 299900,
            currency: "INR",
            pending_renewal_request: { ticket_id: "RNW-1234", plan_name: "Pro Club" },
          },
          plans: [
            { id: "plan-1", name: "Pro Club", price_cents: 299900, currency: "INR", billing_period: "month", description: "Full access" },
            { id: "plan-2", name: "Enterprise", price_cents: 599900, currency: "INR", billing_period: "month", description: "Multi-branch" },
          ],
          isLoading: false,
          isRefreshing: false,
          onRefresh: () => {},
          title: "Gym Platform Plan Expired",
          description: "Renew to unlock gym management.",
          expiryDateIso: "2026-12-01",
          disabledModules: LOCKED_OWNER_MODULES,
          selectedPlanId: selectedPlan,
          setSelectedPlanId: (id) => { selectedPlan = id; },
          paymentReference: "UTR-99",
          setPaymentReference: () => {},
          note: "",
          setNote: () => {},
          notice: null,
          isSubmitting: false,
          onSubmitRenewal: () => { submitted += 1; },
          isCheckingStatus: false,
          onCheckActivation: () => { checkedOwner += 1; },
          isSigningOut: false,
          onSignOut: () => {},
        },
      },
    }),
  );
  const ownerTexts = collectText(ownerTree);
  assert.ok(ownerTexts.includes("PLAN ACTIVATION ONLY"));
  assert.ok(ownerTexts.includes("Renewal Request Submitted"));
  assert.ok(ownerTexts.some((t) => t.includes("RNW-1234")));
  const disabledOwnerChips = collectNodes(ownerTree, (n) => n.props?.accessibilityState?.disabled === true);
  assert.equal(disabledOwnerChips.length, 5, "All 5 disabled owner options must render disabled");

  collectNodes(ownerTree, (n) => n.props?.accessibilityLabel === "Select Enterprise plan")[0].props.onPress();
  assert.equal(selectedPlan, "plan-2");
  collectNodes(ownerTree, (n) => n.props?.accessibilityLabel === "Submit Renewal Request")[0].props.onPress();
  collectNodes(ownerTree, (n) => n.props?.accessibilityLabel === "Check Activation Status")[0].props.onPress();
  assert.equal(submitted, 1);
  assert.equal(checkedOwner, 1);

  // (c) Verify strict 8-color mobile palette & Dual-UI isolation on BOTH new mobile views
  const allowedHex = new Set([
    "#F2F2F7", "#FFFFFF", "#000000", "#1C1C1E",
    "#E91E63", "#007AFF", "#34C759", "#FF3B30",
    "#FFF", "#000",
  ]);
  for (const rel of [
    "screens/member/MemberPlanActivationScreen.tsx",
    "screens/saas/OwnerPlanActivationScreen.tsx",
  ]) {
    const src = fs.readFileSync(path.join(mobileDir, rel), "utf8");
    const found = src.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    const bad = [...new Set(found.map((h) => h.toUpperCase()).filter((h) => !allowedHex.has(h)))];
    assert.deepEqual(bad, [], `Disallowed hex colors in ${rel}: ${bad.join(", ")}`);
    assert.equal(/\buseQuery\b|\buseMutation\b|\bapiClient\b|expo-secure-store/.test(src), false, `Dual-UI violation in ${rel}`);
  }
});
