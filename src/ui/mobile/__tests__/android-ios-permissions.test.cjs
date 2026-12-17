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
const frontendDir = path.resolve(srcDir, "..");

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

async function flushMicrotasks(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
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

function createPlatformRnMock({
  os = "android",
  version = 34,
  androidGranted = new Set(),
  androidRequestOutcomes = {},
  linkingCalls = [],
  canOpenHealthUrl = true,
} = {}) {
  const androidRequests = [];
  const rn = {
    AppState: {
      currentState: "active",
      addEventListener: () => ({ remove: () => {} }),
    },
    Linking: {
      canOpenURL: async (url) => {
        linkingCalls.push({ kind: "canOpenURL", url });
        return canOpenHealthUrl;
      },
      openURL: async (url) => {
        linkingCalls.push({ kind: "openURL", url });
      },
      openSettings: async () => {
        linkingCalls.push({ kind: "openSettings" });
      },
    },
    Modal: createHostComponent("Modal"),
    PermissionsAndroid: {
      RESULTS: {
        GRANTED: "granted",
        DENIED: "denied",
        NEVER_ASK_AGAIN: "never_ask_again",
      },
      check: async (perm) => androidGranted.has(perm),
      request: async (perm, rationale) => {
        androidRequests.push({ perm, rationale });
        const outcome = androidRequestOutcomes[perm] ?? "granted";
        if (outcome === "granted") androidGranted.add(perm);
        return outcome;
      },
    },
    Platform: {
      OS: os,
      Version: version,
      select: (o) => o[os] ?? o.default,
    },
    Pressable: createHostComponent("Pressable"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      flatten: (v) =>
        Array.isArray(v)
          ? Object.assign({}, ...v.filter(Boolean).map((x) => rn.StyleSheet.flatten(x)))
          : v || {},
    },
    Text: createHostComponent("Text"),
    View: createHostComponent("View"),
    __androidRequests: androidRequests,
  };
  return rn;
}

// ============================================================================
// Unit 1: Native AndroidManifest.xml, app.json & Expo Config Plugin Validation
// ============================================================================

test("Unit 1: AndroidManifest.xml, app.json, and withFitnessPermissions plugin declare all Android & iPhone fitness permissions", () => {
  const manifestPath = path.join(frontendDir, "android/app/src/main/AndroidManifest.xml");
  const manifest = fs.readFileSync(manifestPath, "utf8");

  const requiredAndroidPerms = [
    "android.permission.ACTIVITY_RECOGNITION",
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.ACCESS_COARSE_LOCATION",
    "android.permission.ACCESS_FINE_LOCATION",
    "android.permission.BODY_SENSORS",
    "android.permission.CAMERA",
    "android.permission.health.READ_STEPS",
    "android.permission.health.READ_DISTANCE",
    "android.permission.health.READ_ACTIVE_CALORIES_BURNED",
    "android.permission.health.READ_TOTAL_CALORIES_BURNED",
    "android.permission.health.READ_EXERCISE",
  ];
  for (const perm of requiredAndroidPerms) {
    assert.ok(manifest.includes(perm), `AndroidManifest.xml must declare ${perm}`);
  }
  assert.ok(
    !manifest.includes('android.permission.CAMERA" tools:node="remove"'),
    "AndroidManifest.xml must NOT strip CAMERA permission",
  );
  assert.ok(
    manifest.includes('com.google.android.apps.healthdata'),
    "AndroidManifest.xml must include Health Connect <queries> package for Android 11+",
  );
  assert.ok(
    manifest.includes("androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"),
    "AndroidManifest.xml must include Android 13 Health Connect rationale intent-filter",
  );
  assert.ok(
    manifest.includes("android.intent.action.VIEW_PERMISSION_USAGE") &&
      manifest.includes("android.intent.category.HEALTH_PERMISSIONS"),
    "AndroidManifest.xml must include Android 14+ Health Connect VIEW_PERMISSION_USAGE alias",
  );

  // Validate app.json for both iPhone (iOS) & Android
  const appJson = JSON.parse(fs.readFileSync(path.join(frontendDir, "app.json"), "utf8"));
  assert.equal(appJson.expo.ios.entitlements["com.apple.developer.healthkit"], true);
  assert.ok(appJson.expo.ios.infoPlist.NSMotionUsageDescription);
  assert.ok(appJson.expo.ios.infoPlist.NSHealthShareUsageDescription);
  assert.ok(appJson.expo.ios.infoPlist.NSLocationWhenInUseUsageDescription);
  assert.ok(appJson.expo.ios.infoPlist.LSApplicationQueriesSchemes.includes("x-apple-health"));
  assert.ok(appJson.expo.plugins.includes("./plugins/withFitnessPermissions"));
  for (const perm of requiredAndroidPerms) {
    assert.ok(appJson.expo.android.permissions.includes(perm), `app.json android.permissions must include ${perm}`);
  }

  // Validate Expo Config Plugin exports function cleanly
  const pluginPath = path.join(frontendDir, "plugins/withFitnessPermissions.js");
  assert.ok(fs.existsSync(pluginPath), "withFitnessPermissions.js plugin must exist");
});

// ============================================================================
// Unit 2: Android API 34 & API 28 Runtime Permissions + Health Settings Launchers
// ============================================================================

test("Unit 2: fitnessSensors checks/requests Android API 34 runtime permissions, supports Android 9 (API 28), and opens Health Connect / Apple Health", async () => {
  // A) Android 14 (API 34)
  const androidGranted = new Set();
  const intentCalls = [];
  const linkingCalls = [];
  const rnAndroid34 = createPlatformRnMock({
    os: "android",
    version: 34,
    androidGranted,
    androidRequestOutcomes: {
      "android.permission.ACTIVITY_RECOGNITION": "granted",
      "android.permission.ACCESS_FINE_LOCATION": "granted",
      "android.permission.POST_NOTIFICATIONS": "denied",
    },
    linkingCalls,
  });

  const sensors34 = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rnAndroid34;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-intent-launcher") {
      return {
        startActivityAsync: async (action) => {
          intentCalls.push(action);
        },
      };
    }
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => true },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });

  assert.equal(
    await sensors34.checkAndroidRuntimePermission(sensors34.ANDROID_PERMISSIONS.ACTIVITY_RECOGNITION, 29),
    "undetermined",
  );
  assert.equal(
    await sensors34.requestAndroidRuntimePermission(
      sensors34.ANDROID_PERMISSIONS.ACTIVITY_RECOGNITION,
      { title: "Activity", message: "Count steps" },
      29,
    ),
    "granted",
  );
  assert.equal(
    await sensors34.checkAndroidRuntimePermission(sensors34.ANDROID_PERMISSIONS.ACTIVITY_RECOGNITION, 29),
    "granted",
  );
  assert.equal(
    await sensors34.requestAndroidRuntimePermission(
      sensors34.ANDROID_PERMISSIONS.POST_NOTIFICATIONS,
      { title: "Notifications", message: "Goal alerts" },
      33,
    ),
    "denied",
  );

  // Android Health Connect launcher uses expo-intent-launcher ACTION_HEALTH_CONNECT_SETTINGS
  assert.equal(await sensors34.openHealthPlatformSettings(), true);
  assert.deepEqual(intentCalls, ["androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"]);

  // B) Android 9 (API 28) — install-time permissions return "granted" cleanly without blocking
  const rnAndroid28 = createPlatformRnMock({ os: "android", version: 28 });
  const sensors28 = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rnAndroid28;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-intent-launcher") return { startActivityAsync: async () => {} };
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => true },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });
  assert.equal(
    await sensors28.checkAndroidRuntimePermission(sensors28.ANDROID_PERMISSIONS.ACTIVITY_RECOGNITION, 29),
    "granted",
  );
  assert.equal(
    await sensors28.checkAndroidRuntimePermission(sensors28.ANDROID_PERMISSIONS.POST_NOTIFICATIONS, 33),
    "granted",
  );

  // C) iPhone (iOS 26) — opens x-apple-health:// cleanly
  const iosLinkingCalls = [];
  const rnIos = createPlatformRnMock({ os: "ios", version: "26.0", linkingCalls: iosLinkingCalls });
  const sensorsIos = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rnIos;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-intent-launcher") return { startActivityAsync: async () => {} };
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => true },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });
  assert.equal(await sensorsIos.openHealthPlatformSettings(), true);
  assert.ok(iosLinkingCalls.some((c) => c.kind === "openURL" && c.url === "x-apple-health://"));
});

// ============================================================================
// Unit 3: useMobilePermissions on Android 14 vs iPhone iOS 26
// ============================================================================

test("Unit 3: useMobilePermissions requests Android ACTIVITY_RECOGNITION, Location & Notifications via PermissionsAndroid + Pedometer", async () => {
  const hooks = createHookRunner();
  const androidGranted = new Set();
  const store = new Map();
  const intentCalls = [];
  const rn = createPlatformRnMock({
    os: "android",
    version: 34,
    androidGranted,
    androidRequestOutcomes: {
      "android.permission.ACTIVITY_RECOGNITION": "granted",
      "android.permission.ACCESS_FINE_LOCATION": "granted",
      "android.permission.POST_NOTIFICATIONS": "granted",
    },
  });

  const sensors = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-intent-launcher") {
      return { startActivityAsync: async (a) => intentCalls.push(a) };
    }
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => true },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });

  const mobilePermsUtil = compileModule(path.join(srcDir, "utils/mobilePermissions.ts"), (id) => require(id));
  let pedometerGranted = false;

  const { useMobilePermissions } = compileModule(path.join(srcDir, "hooks/useMobilePermissions.ts"), (id) => {
    if (id === "react") return hooks.runtime;
    if (id === "react-native") return rn;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-camera") {
      return {
        Camera: {
          getCameraPermissionsAsync: async () => ({ granted: false, status: "undetermined", canAskAgain: true }),
          requestCameraPermissionsAsync: async () => ({ granted: true, status: "granted", canAskAgain: true }),
        },
      };
    }
    if (id === "expo-sensors") {
      return {
        Pedometer: {
          getPermissionsAsync: async () => ({
            granted: pedometerGranted,
            status: pedometerGranted ? "granted" : "undetermined",
            canAskAgain: true,
          }),
          requestPermissionsAsync: async () => {
            pedometerGranted = true;
            return { granted: true, status: "granted", canAskAgain: true };
          },
        },
      };
    }
    if (id === "expo-notifications") throw new Error("not linked — force Android 13 POST_NOTIFICATIONS fallback");
    if (id === "expo-secure-store") {
      return {
        getItemAsync: async (k) => store.get(k) ?? null,
        setItemAsync: async (k, v) => store.set(k, v),
      };
    }
    if (id.endsWith("services/fitnessSensors")) return sensors;
    if (id.endsWith("notificationDelivery")) return { enableNotificationDelivery: async () => "ok" };
    if (id.endsWith("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { id: "android-user-1" } }) };
    if (id.endsWith("mobilePermissions")) return mobilePermsUtil;
    throw new Error(`Unexpected import: ${id}`);
  });

  let state = hooks.run(() => useMobilePermissions());
  await flushMicrotasks();
  state = hooks.run(() => useMobilePermissions());

  assert.equal(state.healthPlatformLabel, "Android Health Connect");
  assert.equal(state.permissionStatuses.motion, "undetermined");
  assert.equal(state.permissionStatuses.location, "undetermined");
  assert.equal(state.permissionStatuses.notifications, "undetermined");
  assert.equal(state.showPermissionsPrompt, true);

  // Request all permissions -> requests Android ACTIVITY_RECOGNITION, ACCESS_FINE_LOCATION, POST_NOTIFICATIONS & Camera
  await state.requestAllPermissions();
  await flushMicrotasks();
  state = hooks.run(() => useMobilePermissions());

  const requestedAndroidPerms = rn.__androidRequests.map((r) => r.perm);
  assert.ok(requestedAndroidPerms.includes("android.permission.ACTIVITY_RECOGNITION"));
  assert.ok(requestedAndroidPerms.includes("android.permission.ACCESS_FINE_LOCATION"));
  assert.ok(requestedAndroidPerms.includes("android.permission.POST_NOTIFICATIONS"));
  assert.equal(state.motionPermissionGranted, true);
  assert.equal(state.locationPermissionGranted, true);
  assert.equal(state.notificationsPermissionGranted, true);

  // Opening Health Connect settings works directly via IntentLauncher
  state.openHealthPlatformSettings();
  await flushMicrotasks();
  assert.deepEqual(intentCalls, ["androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"]);
  hooks.unmount();
});

// ============================================================================
// Unit 4: useDailySteps Works on Budget Android (Accelerometer Fallback) & iPhone Core Motion
// ============================================================================

test("Unit 4: useDailySteps respects Android ACTIVITY_RECOGNITION, falls back to Accelerometer on budget Android, and recovers iPhone Core Motion hourly steps", async () => {
  // A) Budget Android without hardware pedometer -> Accelerometer fallback activates ONLY after ACTIVITY_RECOGNITION granted
  const androidHooks = createHookRunner();
  const androidGranted = new Set();
  const rnAndroid = createPlatformRnMock({
    os: "android",
    version: 34,
    androidGranted,
    androidRequestOutcomes: { "android.permission.ACTIVITY_RECOGNITION": "granted" },
  });
  let accelListener = null;
  let pedPermGranted = false;

  const sensorsAndroid = compileModule(path.join(srcDir, "services/fitnessSensors.ts"), (id) => {
    if (id === "react-native") return rnAndroid;
    if (id === "expo-constants") return { appOwnership: "standalone" };
    if (id === "expo-intent-launcher") return { startActivityAsync: async () => {} };
    if (id === "expo-sensors") {
      return {
        Pedometer: { isAvailableAsync: async () => false },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    throw new Error(`Unexpected import: ${id}`);
  });

  const { useDailySteps: useAndroidSteps } = compileModule(path.join(srcDir, "hooks/useDailySteps.ts"), (id) => {
    if (id === "react") return androidHooks.runtime;
    if (id === "react-native") return rnAndroid;
    if (id === "expo-sensors") {
      return {
        Pedometer: {
          getPermissionsAsync: async () => ({
            granted: pedPermGranted,
            canAskAgain: true,
          }),
          requestPermissionsAsync: async () => {
            pedPermGranted = true;
            return { granted: true, canAskAgain: true };
          },
          isAvailableAsync: async () => false, // Budget Android phone without TYPE_STEP_COUNTER
        },
        Accelerometer: {
          isAvailableAsync: async () => true,
          setUpdateInterval: () => {},
          addListener: (cb) => {
            accelListener = cb;
            return { remove: () => { accelListener = null; } };
          },
        },
      };
    }
    if (id === "expo-secure-store") return { getItemAsync: async () => null, setItemAsync: async () => {} };
    if (id.endsWith("services/fitnessSensors")) return sensorsAndroid;
    if (id.endsWith("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { id: "budget-android" } }) };
    throw new Error(`Unexpected import: ${id}`);
  });

  let aState = androidHooks.run(() => useAndroidSteps({ autoRequest: false }));
  await flushMicrotasks();
  aState = androidHooks.run(() => useAndroidSteps({ autoRequest: false }));
  assert.equal(aState.status, "permission", "Must wait for ACTIVITY_RECOGNITION before starting Accelerometer");
  assert.equal(accelListener, null, "Must NOT listen to Accelerometer before permission granted");

  // User taps Allow (enable())
  aState.enable();
  aState = androidHooks.run(() => useAndroidSteps({ autoRequest: false }));
  await flushMicrotasks();
  aState = androidHooks.run(() => useAndroidSteps({ autoRequest: false }));
  assert.equal(aState.status, "tracking");
  assert.ok(accelListener, "Accelerometer fallback should start once Android ACTIVITY_RECOGNITION is granted");

  // Simulate real walking peak (magG > 1.22 -> step counted)
  accelListener({ x: 0.9, y: 0.9, z: 0.5 }); // sqrt(1.87) = 1.367G
  aState = androidHooks.run(() => useAndroidSteps({ autoRequest: false }));
  assert.equal(aState.steps, 1);
  androidHooks.unmount();

  // B) iPhone (iOS) Core Motion hourly history recovery + live watchStepCount
  const iosHooks = createHookRunner();
  const rnIos = createPlatformRnMock({ os: "ios", version: "26.0" });
  let iosWatchCb = null;

  const { useDailySteps: useIosSteps } = compileModule(path.join(srcDir, "hooks/useDailySteps.ts"), (id) => {
    if (id === "react") return iosHooks.runtime;
    if (id === "react-native") return rnIos;
    if (id === "expo-sensors") {
      return {
        Pedometer: {
          getPermissionsAsync: async () => ({ granted: true, canAskAgain: true }),
          isAvailableAsync: async () => true,
          getStepCountAsync: async () => ({ steps: 250 }),
          watchStepCount: (cb) => {
            iosWatchCb = cb;
            return { remove: () => { iosWatchCb = null; } };
          },
        },
        Accelerometer: { isAvailableAsync: async () => true },
      };
    }
    if (id === "expo-secure-store") return { getItemAsync: async () => null, setItemAsync: async () => {} };
    if (id.endsWith("services/fitnessSensors")) {
      return { readAuthorizedHealthDaySnapshot: async () => null };
    }
    if (id.endsWith("useAuthStore")) return { useAuthStore: (sel) => sel({ user: { id: "iphone-user" } }) };
    throw new Error(`Unexpected import: ${id}`);
  });

  iosHooks.run(() => useIosSteps({ autoRequest: false }));
  await flushMicrotasks(8);
  let iState = iosHooks.run(() => useIosSteps({ autoRequest: false }));
  assert.equal(iState.status, "tracking");
  assert.ok(iState.steps >= 250, "iPhone must recover today's Core Motion hourly steps from midnight");
  const beforeLive = iState.steps;
  iosWatchCb({ steps: 120 });
  iState = iosHooks.run(() => useIosSteps({ autoRequest: false }));
  assert.equal(iState.steps, beforeLive + 120, "Live iPhone watchStepCount must increment real steps immediately");
  iosHooks.unmount();
});

// ============================================================================
// Unit 5: PermissionsOnboardingModal Shows Platform-Accurate Android & iPhone UI
// ============================================================================

test("Unit 5: PermissionsOnboardingModal displays Android Health Connect + Physical Activity on Android and Apple Health + Core Motion on iPhone", () => {
  function loadModalFor(os) {
    const rn = createPlatformRnMock({ os, version: os === "android" ? 34 : "26.0" });
    const colors = compileModule(path.join(srcDir, "theme/colors.ts"), (id) =>
      id === "react-native" ? rn : require(id),
    );
    const mobileTheme = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
      if (id === "react-native") return rn;
      if (id.endsWith("theme/colors")) return colors;
      return require(id);
    });
    return compileModule(path.join(mobileDir, "components/PermissionsOnboardingModal.tsx"), (id) => {
      if (id === "react") return React;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.endsWith("AppThemeProvider")) return { useAppTheme: () => ({ isDark: false }) };
      if (id.endsWith("theme/theme")) return mobileTheme;
      if (id.endsWith("AdaptiveGlassSurface")) {
        return { AdaptiveGlassSurface: createHostComponent("AdaptiveGlassSurface") };
      }
      if (id.endsWith("NativePressable")) return { Pressable: createHostComponent("Pressable") };
      throw new Error(`Unexpected import: ${id}`);
    });
  }

  // Android view
  let androidHealthOpened = 0;
  const { PermissionsOnboardingModal: AndroidModal } = loadModalFor("android");
  const androidTree = renderTree(
    AndroidModal({
      visible: true,
      statuses: {
        motion: "undetermined",
        health: "unavailable",
        location: "undetermined",
        notifications: "undetermined",
        camera: "undetermined",
      },
      onOpenHealthSettings: () => { androidHealthOpened += 1; },
    }),
  );
  const androidText = collectText(androidTree);
  assert.ok(androidText.includes("Physical Activity · Motion & Step Sensor"));
  assert.ok(androidText.includes("Android Health Connect"));
  assert.ok(androidText.includes("Location (Outdoor Workouts)"));
  const openHcBtn = collectNodes(
    androidTree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Open Android Health Connect",
  )[0];
  assert.ok(openHcBtn, "Android Health Connect Open button must be actionable");
  openHcBtn.props.onPress();
  assert.equal(androidHealthOpened, 1);

  // iPhone view
  let iosHealthOpened = 0;
  const { PermissionsOnboardingModal: IosModal } = loadModalFor("ios");
  const iosTree = renderTree(
    IosModal({
      visible: true,
      statuses: {
        motion: "undetermined",
        health: "unavailable",
        location: "undetermined",
        notifications: "undetermined",
        camera: "undetermined",
      },
      onOpenHealthSettings: () => { iosHealthOpened += 1; },
    }),
  );
  const iosText = collectText(iosTree);
  assert.ok(iosText.includes("Motion & Step Sensor"));
  assert.ok(iosText.includes("Apple Health (HealthKit)"));
  assert.ok(iosText.includes("Location (Outdoor Workouts)"));
  const openHkBtn = collectNodes(
    iosTree,
    (n) => n.type === "Pressable" && n.props?.accessibilityLabel === "Open Apple Health (HealthKit)",
  )[0];
  assert.ok(openHkBtn, "Apple Health Open button must be actionable on iPhone");
  openHkBtn.props.onPress();
  assert.equal(iosHealthOpened, 1);
});
