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
  const Pressable = (props) => {
    const resolvedStyle =
      typeof props?.style === "function" ? props.style({ pressed: false }) : props?.style;
    return React.createElement("Pressable", { ...props, style: resolvedStyle }, props?.children);
  };
  Pressable.displayName = "Pressable";

  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    FlatList: createHostComponent("FlatList"),
    Image: createHostComponent("Image"),
    Linking: { openURL: async () => {} },
    Modal: createHostComponent("Modal"),
    Platform: { OS: os, Version: "26.0", select: (o) => o[os] ?? o.default },
    Pressable,
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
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

function loadColorsModule() {
  return compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
}

function loadMobileThemeModule(rn) {
  const colorsMod = loadColorsModule();
  return compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.includes("theme/colors")) return colorsMod;
    throw new Error(`Unexpected require in theme.ts: ${id}`);
  });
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

function getNodeText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getNodeText).join("");
  if (typeof node === "object" && node.props?.children !== undefined) {
    return getNodeText(node.props.children);
  }
  return "";
}

function findTextNode(tree, text) {
  const matches = collectNodes(
    tree,
    (node) => node.type === "Text" && getNodeText(node).trim() === text,
  );
  assert.ok(matches.length > 0, `Expected to find <Text>${text}</Text>`);
  return matches[0];
}

const SAMPLE_MEMBERSHIP = {
  member_uuid: "mem-001",
  member_name: "Mahesh",
  gym_name: "PulseFit Studio",
  membership_plan_uuid: "plan-std",
  membership_plan_name: "Standard Monthly",
  plan_description: "Full access + group classes",
  plan_price_cents: 199900,
  plan_currency: "INR",
  plan_duration_days: 30,
  plan_daily_visit_limit: 2,
  days_remaining: 18,
  start_date: "2026-12-01",
  expiry_date: "2026-12-31",
  status: "active",
  available_plans: [
    {
      plan_uuid: "plan-std",
      name: "Standard Monthly",
      price_cents: 199900,
      currency: "INR",
      duration_days: 30,
      description: "Most popular monthly membership",
      daily_visit_limit: 2,
      benefits: ["Full Gym Access", "Cardio Zone"],
    },
    {
      plan_uuid: "plan-basic",
      name: "Basic Pass",
      price_cents: 99900,
      currency: "INR",
      duration_days: 30,
      description: "Essential access",
      daily_visit_limit: 1,
      benefits: ["Main Floor Access"],
    },
  ],
  history: [
    {
      membership_uuid: "pay-001",
      membership_plan_name: "Standard Monthly",
      amount_cents: 199900,
      currency: "INR",
      paid_at: "2026-12-01",
      start_date: "2026-12-01",
      expiry_date: "2026-12-31",
      status: "paid",
    },
  ],
};

function loadMobileMembershipScreen({ isDark }) {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "ios" });
  const colorsMod = loadColorsModule();
  const themeMod = loadMobileThemeModule(rn);
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;

  const mod = compileModule(
    path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"),
    (id) => {
      if (id === "react") return runner.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
      if (id === "react-native-svg") {
        return new Proxy({}, { get: (_, prop) => createHostComponent(String(prop)) });
      }
      if (id === "react-native-qrcode-svg") return { __esModule: true, default: createHostComponent("QRCode") };
      if (id === "@tanstack/react-query") {
        return { useQueryClient: () => ({ invalidateQueries: () => {} }) };
      }
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ isDark, colors: activeColors }) };
      }
      if (id === "../../theme/theme") return themeMod;
      if (id.includes("MemberPaymentReceipt")) {
        return {
          MemberPaymentReceipt: ({ children }) =>
            typeof children === "function" ? children(() => {}, false) : null,
        };
      }
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("/components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("useAuthStore")) {
        return {
          useAuthStore: (selector) => selector({ user: { id: "u-1", full_name: "Mahesh", gym_name: "PulseFit Studio" } }),
        };
      }
      if (id.includes("MemberAttendanceScreen")) {
        return { MemberAttendanceScreenView: createHostComponent("MemberAttendanceScreenView") };
      }
      return new Proxy({}, { get: (_, prop) => createHostComponent(String(prop)) });
    },
  );

  return { MemberMembershipScreenView: mod.MemberMembershipScreenView, runner };
}

function loadWebMembershipScreen({ isDark }) {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "web" });
  const colorsMod = loadColorsModule();
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;

  const mod = compileModule(
    path.join(uiDir, "web/pages/member/MemberMembershipScreenView.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-linear-gradient") return { LinearGradient: createHostComponent("LinearGradient") };
      if (id === "@react-navigation/native") {
        return { useNavigation: () => ({ goBack: () => {}, navigate: () => {} }) };
      }
      if (id === "@tanstack/react-query") {
        return { useQueryClient: () => ({ invalidateQueries: () => {} }) };
      }
      if (id === "react-native-qrcode-svg") return { __esModule: true, default: createHostComponent("QRCode") };
      if (id.includes("theme/colors")) return colorsMod;
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ isDark, colors: activeColors }) };
      }
      if (id.includes("hooks/useMember")) {
        return {
          useMemberMembership: () => ({ data: SAMPLE_MEMBERSHIP, isLoading: false }),
          useMemberNotifications: () => ({ data: [] }),
          memberQueryKeys: { membership: () => ["member", "membership"] },
        };
      }
      if (id.includes("useAuthStore")) {
        return {
          useAuthStore: (selector) => selector({ user: { id: "u-1", full_name: "Mahesh", gym_name: "PulseFit Studio" } }),
        };
      }
      if (id.includes("MemberPaymentReceipt")) {
        return {
          MemberPaymentReceipt: ({ children }) =>
            typeof children === "function" ? children(() => {}, false) : null,
        };
      }
      if (id.includes("membershipCheckout")) return { membershipCheckoutApi: { submit: async () => {} } };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "Error" };
      return new Proxy({}, { get: (_, prop) => createHostComponent(String(prop)) });
    },
  );

  return { MemberMembershipScreenView: mod.MemberMembershipScreenView, runner };
}

function loadReceiptComponent({ isDark }) {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "ios" });
  const colorsMod = loadColorsModule();
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;

  const mod = compileModule(
    path.join(srcDir, "features/operations/MemberPaymentReceipt.tsx"),
    (id) => {
      if (id === "react") return runner.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "react-native-safe-area-context") {
        return { SafeAreaView: createHostComponent("SafeAreaView") };
      }
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "@tanstack/react-query") {
        return {
          useMutation: () => ({
            mutate: () => {},
            isPending: true,
            error: null,
            data: null,
          }),
        };
      }
      if (id === "expo-print") return { printToFileAsync: async () => ({ uri: "" }), printAsync: async () => {} };
      if (id === "expo-sharing") return { isAvailableAsync: async () => false, shareAsync: async () => {} };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ isDark, colors: activeColors }) };
      }
      if (id.includes("services/api/client")) return { apiClient: { get: async () => ({}) }, getApiErrorMessage: () => "" };
      if (id.includes("PrimaryButton")) return { PrimaryButton: createHostComponent("PrimaryButton") };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
      if (id.includes("utils/memberReceipt")) {
        return {
          formatReceiptPaidAt: () => "Dec 1, 2026",
          formatReceiptPaymentMethod: () => "UPI",
          generateMemberReceiptPdf: async () => null,
          memberReceiptHtml: () => "",
          receiptAmount: () => "₹1,999",
          receiptZeroAmount: () => "₹0",
        };
      }
      throw new Error(`Unexpected require in MemberPaymentReceipt.tsx: ${id}`);
    },
  );

  return { MemberPaymentReceipt: mod.MemberPaymentReceipt, runner };
}

function loadWebActivationScreens({ isDark }) {
  const runner = createHookRunner();
  const rn = createNativeMock({ os: "web" });
  const colorsMod = loadColorsModule();
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;

  const resolver = (id) => {
    if (id === "react") return runner.runtime;
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") return rn;
    if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
    if (id.includes("AppThemeProvider")) {
      return { useAppTheme: () => ({ isDark, colors: activeColors }) };
    }
    if (id.includes("membershipExpiry")) return { formatMembershipExpiryDate: (d) => d };
    if (id.includes("formatters")) return { formatCurrency: (cents) => `₹${Math.round(cents / 100)}` };
    throw new Error(`Unexpected require in web activation screen: ${id}`);
  };

  const memberMod = compileModule(
    path.join(uiDir, "web/pages/member/MemberPlanActivationScreen.tsx"),
    resolver,
  );
  const ownerMod = compileModule(
    path.join(uiDir, "web/pages/saas/OwnerPlanActivationScreen.tsx"),
    resolver,
  );

  return {
    MemberPlanActivationScreenView: memberMod.MemberPlanActivationScreenView,
    OwnerPlanActivationScreenView: ownerMod.OwnerPlanActivationScreenView,
    runner,
  };
}

test("Mobile Plan & Renewal uses full White (Light) theme when isDark=false", () => {
  const { MemberMembershipScreenView, runner } = loadMobileMembershipScreen({ isDark: false });
  const model = {
    kind: "view1",
    props: {
      queryRefresh: () => null,
      query: { data: SAMPLE_MEMBERSHIP, isLoading: false, isRefetching: false, error: null, refetch: () => {} },
      navigation: { navigate: () => {} },
    },
  };

  const tree = renderTree(runner.run(() => MemberMembershipScreenView({ model })));
  const screenNodes = collectNodes(tree, (n) => n.type === "Screen");
  assert.equal(screenNodes.length, 1);
  assert.equal(flattenStyle(screenNodes[0].props.style).backgroundColor, "#F2F2F7");
  assert.equal(flattenStyle(screenNodes[0].props.contentContainerStyle).backgroundColor, "#F2F2F7");

  const heading = findTextNode(tree, "Membership");
  assert.equal(flattenStyle(heading.props.style).color, "#000000");

  const chooseHeading = findTextNode(tree, "Choose Your Plan");
  assert.equal(flattenStyle(chooseHeading.props.style).color, "#000000");

  const historyHeading = findTextNode(tree, "Membership History");
  assert.equal(flattenStyle(historyHeading.props.style).color, "#000000");

  // Non-popular CTA button should have crisp dark text on light inset surface
  const basicCta = findTextNode(tree, "Choose Basic Pass");
  assert.equal(flattenStyle(basicCta.props.style).color, "#000000");

  // Popular CTA keeps white text on pink button
  const popularCta = findTextNode(tree, "Choose Standard Monthly");
  assert.equal(flattenStyle(popularCta.props.style).color, "#FFFFFF");

  // Receipt icon container must NOT be solid #E91E63 (which previously hid the #E91E63 icon)
  const receiptContainers = collectNodes(tree, (n) => {
    if (n.type !== "View") return false;
    const s = flattenStyle(n.props.style);
    return s.width === 40 && s.height === 40 && s.borderRadius === 20;
  });
  assert.equal(receiptContainers.length, 1);
  assert.equal(flattenStyle(receiptContainers[0].props.style).backgroundColor, "rgba(233, 30, 99, 0.10)");

  // Active plan card uses crisp white surface
  const activeCards = collectNodes(tree, (n) => {
    if (n.type !== "View") return false;
    const s = flattenStyle(n.props.style);
    return s.borderRadius === 22 && s.marginBottom === 22;
  });
  assert.equal(activeCards.length, 1);
  assert.equal(flattenStyle(activeCards[0].props.style).backgroundColor, "#FFFFFF");

  // Modals also use light white surface & black titles
  const modalCards = collectNodes(tree, (n) => {
    if (n.type !== "Pressable") return false;
    const s = flattenStyle(n.props.style);
    return s.borderRadius === 24 && (s.maxWidth === 360 || s.maxWidth === 380);
  });
  assert.equal(modalCards.length, 2);
  for (const card of modalCards) {
    assert.equal(flattenStyle(card.props.style).backgroundColor, "#FFFFFF");
  }
});

test("Mobile Plan & Renewal uses full Dark theme when isDark=true", () => {
  const { MemberMembershipScreenView, runner } = loadMobileMembershipScreen({ isDark: true });
  const model = {
    kind: "view1",
    props: {
      queryRefresh: () => null,
      query: { data: SAMPLE_MEMBERSHIP, isLoading: false, isRefetching: false, error: null, refetch: () => {} },
      navigation: { navigate: () => {} },
    },
  };

  const tree = renderTree(runner.run(() => MemberMembershipScreenView({ model })));
  const screenNodes = collectNodes(tree, (n) => n.type === "Screen");
  assert.equal(flattenStyle(screenNodes[0].props.style).backgroundColor, "#000000");
  assert.equal(flattenStyle(screenNodes[0].props.contentContainerStyle).backgroundColor, "#000000");

  const heading = findTextNode(tree, "Membership");
  assert.equal(flattenStyle(heading.props.style).color, "#FFFFFF");

  const activeCards = collectNodes(tree, (n) => {
    if (n.type !== "View") return false;
    const s = flattenStyle(n.props.style);
    return s.borderRadius === 22 && s.marginBottom === 22;
  });
  assert.equal(activeCards.length, 1);
  assert.equal(flattenStyle(activeCards[0].props.style).backgroundColor, "#1C1C1E");

  const receiptContainers = collectNodes(tree, (n) => {
    if (n.type !== "View") return false;
    const s = flattenStyle(n.props.style);
    return s.width === 40 && s.height === 40 && s.borderRadius === 20;
  });
  assert.equal(flattenStyle(receiptContainers[0].props.style).backgroundColor, "rgba(233, 30, 99, 0.16)");

  const modalCards = collectNodes(tree, (n) => {
    if (n.type !== "Pressable") return false;
    const s = flattenStyle(n.props.style);
    return s.borderRadius === 24 && (s.maxWidth === 360 || s.maxWidth === 380);
  });
  assert.equal(modalCards.length, 2);
  for (const card of modalCards) {
    assert.equal(flattenStyle(card.props.style).backgroundColor, "#1C1C1E");
  }
});

test("Web Plan & Renewal dynamically switches between White (Light) and Dark theme", () => {
  const light = loadWebMembershipScreen({ isDark: false });
  const lightTree = renderTree(light.runner.run(() => light.MemberMembershipScreenView()));
  assert.equal(flattenStyle(lightTree.props.style).backgroundColor, "#F2F2F7");
  assert.equal(flattenStyle(findTextNode(lightTree, "Membership").props.style).color, "#000000");
  assert.equal(flattenStyle(findTextNode(lightTree, "Choose your plan").props.style).color, "#000000");
  assert.equal(flattenStyle(findTextNode(lightTree, "Membership History").props.style).color, "#000000");

  const lightBackIcon = collectNodes(lightTree, (n) => n.type === "Ionicons" && n.props.name === "chevron-back")[0];
  assert.equal(lightBackIcon.props.color, "#000000");

  const dark = loadWebMembershipScreen({ isDark: true });
  const darkTree = renderTree(dark.runner.run(() => dark.MemberMembershipScreenView()));
  assert.equal(flattenStyle(darkTree.props.style).backgroundColor, "#000000");
  assert.equal(flattenStyle(findTextNode(darkTree, "Membership").props.style).color, "#FFFFFF");
  assert.equal(flattenStyle(findTextNode(darkTree, "Choose your plan").props.style).color, "#FFFFFF");

  const darkBackIcon = collectNodes(darkTree, (n) => n.type === "Ionicons" && n.props.name === "chevron-back")[0];
  assert.equal(darkBackIcon.props.color, "#FFFFFF");

  // Ensure module-level dark lock was removed
  const webSource = fs.readFileSync(
    path.join(uiDir, "web/pages/member/MemberMembershipScreenView.tsx"),
    "utf8",
  );
  assert.doesNotMatch(webSource, /^const C = getMemberC\(darkThemeColors\);/m);
});

test("MemberPaymentReceipt bottom sheet and desktop modal honor Light and Dark themes", () => {
  const light = loadReceiptComponent({ isDark: false });
  const lightBottomSheet = renderTree(
    light.runner.run(() => light.MemberPaymentReceipt({ paymentId: "p-1", mobileBottomSheet: true })),
  );
  assert.equal(flattenStyle(findTextNode(lightBottomSheet, "Payment Receipt").props.style).color, "#000000");
  const lightSheetCard = collectNodes(
    lightBottomSheet,
    (n) => n.type === "Pressable" && flattenStyle(n.props.style).borderTopLeftRadius === 28,
  )[0];
  assert.equal(flattenStyle(lightSheetCard.props.style).backgroundColor, "#FFFFFF");

  const dark = loadReceiptComponent({ isDark: true });
  const darkBottomSheet = renderTree(
    dark.runner.run(() => dark.MemberPaymentReceipt({ paymentId: "p-1", mobileBottomSheet: true })),
  );
  assert.equal(flattenStyle(findTextNode(darkBottomSheet, "Payment Receipt").props.style).color, "#FFFFFF");
  const darkSheetCard = collectNodes(
    darkBottomSheet,
    (n) => n.type === "Pressable" && flattenStyle(n.props.style).borderTopLeftRadius === 28,
  )[0];
  assert.equal(flattenStyle(darkSheetCard.props.style).backgroundColor, "#1C1C1E");

  // Full-screen modal loading text must be readable (never dark-on-dark)
  const darkFull = renderTree(
    dark.runner.run(() => dark.MemberPaymentReceipt({ paymentId: "p-1", mobileBottomSheet: false })),
  );
  assert.equal(
    flattenStyle(findTextNode(darkFull, "Generating official receipt...").props.style).color,
    "#FFFFFF",
  );
});

test("Web Plan Activation screens adapt cleanly to Light and Dark themes", () => {
  const memberModel = {
    kind: "view1",
    props: {
      title: "Membership Plan Expired",
      description: "Reactivate your membership plan.",
      expiryDateIso: "2026-12-01",
      disabledModules: [{ key: "workouts", label: "Workouts" }],
      isCheckingStatus: false,
      statusMessage: null,
      onCheckActivation: () => {},
      onSignOut: () => {},
      isSigningOut: false,
      MembershipContent: null,
    },
  };
  const ownerModel = {
    kind: "view1",
    props: {
      user: { gym_name: "PulseFit HQ" },
      gym: { name: "PulseFit HQ" },
      subscription: { plan_name: "Growth", dues_cents: 0, currency: "INR" },
      plans: [],
      isLoading: false,
      title: "Gym Subscription Expired",
      description: "Renew to restore access.",
      expiryDateIso: "2026-12-01",
      disabledModules: [{ key: "members", label: "Members" }],
      selectedPlanId: null,
      setSelectedPlanId: () => {},
      paymentReference: "",
      setPaymentReference: () => {},
      note: "",
      setNote: () => {},
      notice: null,
      isSubmitting: false,
      onSubmitRenewal: () => {},
      isCheckingStatus: false,
      onCheckActivation: () => {},
      isSigningOut: false,
      onSignOut: () => {},
    },
  };

  const light = loadWebActivationScreens({ isDark: false });
  const lightMember = renderTree(light.runner.run(() => light.MemberPlanActivationScreenView({ model: memberModel })));
  assert.equal(flattenStyle(lightMember.props.style).backgroundColor, "#F2F2F7");
  assert.equal(flattenStyle(findTextNode(lightMember, "Membership Plan Expired").props.style).color, "#000000");

  const lightOwner = renderTree(light.runner.run(() => light.OwnerPlanActivationScreenView({ model: ownerModel })));
  assert.equal(flattenStyle(lightOwner.props.style).backgroundColor, "#F2F2F7");
  assert.equal(flattenStyle(findTextNode(lightOwner, "Gym Subscription Expired").props.style).color, "#000000");

  const dark = loadWebActivationScreens({ isDark: true });
  const darkMember = renderTree(dark.runner.run(() => dark.MemberPlanActivationScreenView({ model: memberModel })));
  assert.equal(flattenStyle(darkMember.props.style).backgroundColor, "#000000");
  assert.equal(flattenStyle(findTextNode(darkMember, "Membership Plan Expired").props.style).color, "#FFFFFF");

  const darkOwner = renderTree(dark.runner.run(() => dark.OwnerPlanActivationScreenView({ model: ownerModel })));
  assert.equal(flattenStyle(darkOwner.props.style).backgroundColor, "#000000");
  assert.equal(flattenStyle(findTextNode(darkOwner, "Gym Subscription Expired").props.style).color, "#FFFFFF");
});
