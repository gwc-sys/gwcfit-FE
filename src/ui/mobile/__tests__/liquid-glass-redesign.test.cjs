const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const React = require("react");
const jsxRuntime = require("react/jsx-runtime");
const ts = require("typescript");

const mobileDir = path.resolve(__dirname, "..");

function createHost(name) {
  const Comp = (props) => React.createElement(name, props, props?.children);
  Comp.displayName = name;
  return Comp;
}

function loadMobileModule(relPath, options = {}) {
  const {
    os = "ios",
    version = "26.0",
    isDark = false,
    reduceTransparency = false,
    reduceMotion = false,
    width = 390,
    fontScale = 1,
  } = options;

  const filePath = path.join(mobileDir, relPath);
  const cache = new Map();

  const rn = {
    Platform: { OS: os, Version: version, select: (v) => v[os] ?? v.default },
    StyleSheet: {
      create: (v) => v,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      absoluteFillObject: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      flatten: (value) =>
        Array.isArray(value)
          ? Object.assign({}, ...value.filter(Boolean).map((item) => rn.StyleSheet.flatten(item)))
          : value || {},
    },
    AccessibilityInfo: {
      isReduceTransparencyEnabled: async () => reduceTransparency,
      isReduceMotionEnabled: async () => reduceMotion,
      isBoldTextEnabled: async () => false,
      addEventListener: () => ({ remove() {} }),
    },
    Keyboard: { addListener: () => ({ remove() {} }) },
    Vibration: { vibrate() {} },
    useWindowDimensions: () => ({ width, height: 844, fontScale }),
    View: createHost("View"),
    Text: createHost("Text"),
    Pressable: createHost("Pressable"),
  };

  function compileFile(target) {
    if (cache.has(target)) return cache.get(target);
    const mod = { exports: {} };
    cache.set(target, mod.exports);
    const js = ts.transpileModule(fs.readFileSync(target, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
      },
    }).outputText;

    const requireMock = (id) => {
      if (id === "react") {
        return {
          ...React,
          useEffect: () => {},
          useMemo: (fn) => fn(),
          useState: (init) => [typeof init === "function" ? init() : init, () => {}],
        };
      }
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "expo-linear-gradient") return { LinearGradient: createHost("LinearGradient") };
      if (id === "react-native-safe-area-context") {
        return { useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) };
      }
      if (id === "react-native-reanimated") {
        return {
          __esModule: true,
          default: { View: createHost("AnimatedView") },
          useReducedMotion: () => reduceMotion,
          useSharedValue: (v) => ({ value: v }),
          useAnimatedStyle: (fn) => fn(),
          withSpring: (v) => v,
        };
      }
      if (id.includes("AppThemeProvider")) {
        return {
          useAppTheme: () => ({
            isDark,
            colors: {
              background: isDark ? "#000000" : "#F2F2F7",
              surface: isDark ? "#1C1C1E" : "#FFFFFF",
              ink: isDark ? "#FFFFFF" : "#000000",
              primary: "#E91E63",
              subtle: isDark ? "#F2F2F7" : "#1C1C1E",
            },
          }),
        };
      }
      if (id.includes("useAccessibilityPreferences")) {
        return {
          useAccessibilityPreferences: () => ({
            reduceTransparency,
            reduceMotion,
            boldText: false,
          }),
        };
      }
      if (id.includes("theme/colors")) {
        return {
          BASE_COLORS: {
            lightBackground: "#F2F2F7",
            lightSurface: "#FFFFFF",
            lightText: "#000000",
            darkBackground: "#000000",
            darkSurface: "#1C1C1E",
            darkText: "#FFFFFF",
            accent: "#E91E63",
            link: "#007AFF",
            success: "#34C759",
            error: "#FF3B30",
          },
          ALPHA: {},
          getThemeColors: () => ({}),
        };
      }
      const base = path.resolve(path.dirname(target), id);
      const resolved = [base + ".tsx", base + ".ts"].find((p) => fs.existsSync(p));
      if (resolved) return compileFile(resolved);
      return {};
    };

    vm.runInNewContext(`(function(require,module,exports){${js}\n})`, {
      console,
      Math,
      Number,
      String,
      Boolean,
      Array,
      Object,
      parseInt,
      Function,
    })(requireMock, mod, mod.exports);
    cache.set(target, mod.exports);
    return mod.exports;
  }

  return { mod: compileFile(filePath), rn };
}

function expand(el) {
  if (el == null || typeof el === "boolean") return [];
  if (typeof el === "string" || typeof el === "number") return [];
  if (Array.isArray(el)) return el.flatMap(expand);
  if (typeof el.type === "function") return expand(el.type(el.props || {}));
  return [el, ...expand(el.props?.children)];
}

test("1. isIosLiquidGlassOS gates native Liquid Glass strictly to iOS 26+", () => {
  const { mod } = loadMobileModule("theme/theme.ts");
  assert.equal(mod.isIosLiquidGlassOS("ios", "26.0"), true);
  assert.equal(mod.isIosLiquidGlassOS("ios", 26), true);
  assert.equal(mod.isIosLiquidGlassOS("ios", "27.1"), true);
  assert.equal(mod.isIosLiquidGlassOS("ios", "18.5"), false);
  assert.equal(mod.isIosLiquidGlassOS("android", 35), false);
  assert.equal(mod.isIosLiquidGlassOS("web", "26.0"), false);
});

test("2. getMobileGlassTokens & getMobileSemanticPalette honor exact 8-color system and Reduce Transparency", () => {
  const { mod } = loadMobileModule("theme/theme.ts");
  const light = mod.getMobileSemanticPalette(false);
  const dark = mod.getMobileSemanticPalette(true);

  assert.equal(light.background, "#F2F2F7");
  assert.equal(light.surface, "#FFFFFF");
  assert.equal(light.textPrimary, "#000000");
  assert.equal(dark.background, "#000000");
  assert.equal(dark.surface, "#1C1C1E");
  assert.equal(dark.textPrimary, "#FFFFFF");
  assert.equal(light.accent, "#E91E63");
  assert.equal(light.link, "#007AFF");
  assert.equal(light.success, "#34C759");
  assert.equal(light.error, "#FF3B30");

  const normalLightGlass = mod.getMobileGlassTokens(false, { reduceTransparency: false });
  const opaqueLightGlass = mod.getMobileGlassTokens(false, { reduceTransparency: true });
  assert.ok(normalLightGlass.regularBg.startsWith("rgba("));
  assert.equal(opaqueLightGlass.regularBg, "#FFFFFF");

  const opaqueDarkGlass = mod.getMobileGlassTokens(true, { reduceTransparency: true });
  assert.equal(opaqueDarkGlass.regularBg, "#1C1C1E");
});

test("3. AdaptiveGlassSurface degrades cleanly across iOS 18, Android, Light/Dark, and Reduce Transparency", () => {
  for (const cfg of [
    { os: "ios", version: "18.4", isDark: false, reduceTransparency: false },
    { os: "ios", version: "26.0", isDark: true, reduceTransparency: false },
    { os: "android", version: 35, isDark: false, reduceTransparency: false },
    { os: "ios", version: "26.0", isDark: true, reduceTransparency: true },
  ]) {
    const { mod, rn } = loadMobileModule("components/AdaptiveGlassSurface.tsx", cfg);
    const tree = expand(
      mod.AdaptiveGlassSurface({
        variant: "regular",
        shape: "capsule",
        interactive: true,
        children: React.createElement("Text", null, "Tab"),
      }),
    );
    const rootView = tree.find((n) => n.type === "View");
    assert.ok(rootView, `renders root View for ${cfg.os} ${cfg.version}`);
    const flat = rn.StyleSheet.flatten(rootView.props.style);
    assert.equal(flat.borderRadius, 999);

    const hasSpecular = tree.some((n) => n.type === "LinearGradient");
    if (cfg.reduceTransparency) {
      assert.equal(hasSpecular, false, "Reduce Transparency omits translucent specular overlay");
      assert.equal(flat.backgroundColor, cfg.isDark ? "#1C1C1E" : "#FFFFFF");
    } else {
      assert.equal(hasSpecular, true, "Fallback renders subtle specular highlight");
    }
  }
});

test("4. FloatingGlassTabBar enforces accessible touch targets, tab semantics, and navigation", () => {
  for (const [os, minTarget] of [
    ["ios", 44],
    ["android", 48],
  ]) {
    const { mod, rn } = loadMobileModule("components/FloatingGlassTabBar.tsx", {
      os,
      version: os === "ios" ? "26.0" : 35,
      isDark: false,
      width: 320,
      fontScale: 1.4,
    });

    const navigated = [];
    const routes = [
      { key: "home-1", name: "MemberHome" },
      { key: "work-2", name: "MemberWorkout" },
      { key: "pass-3", name: "MemberAttendance" },
    ];
    const descriptors = Object.fromEntries(
      routes.map((r) => [
        r.key,
        {
          options: {
            title: r.name,
            tabBarIcon: ({ color }) => React.createElement("Icon", { color }),
          },
        },
      ]),
    );

    const nodes = expand(
      mod.FloatingGlassTabBar({
        state: { index: 0, routes },
        descriptors,
        navigation: {
          emit: () => ({ defaultPrevented: false }),
          navigate: (name) => navigated.push(name),
        },
      }),
    );

    const tabs = nodes.filter((n) => n.props?.accessibilityRole === "tab");
    assert.equal(tabs.length, 3);
    assert.equal(tabs[0].props.accessibilityState.selected, true);
    assert.equal(tabs[1].props.accessibilityState.selected, false);

    const tabStyle = rn.StyleSheet.flatten(
      typeof tabs[0].props.style === "function"
        ? tabs[0].props.style({ pressed: false })
        : tabs[0].props.style,
    );
    assert.ok(tabStyle.minHeight >= minTarget, `${os}: tab target >= ${minTarget}`);

    tabs[1].props.onPress();
    assert.deepEqual(navigated, ["MemberWorkout"]);
  }
});

test("5. Zero off-palette hex colors remain in frontend/src/ui/mobile", () => {
  const allowed = new Set([
    "#F2F2F7",
    "#FFFFFF",
    "#000000",
    "#1C1C1E",
    "#E91E63",
    "#007AFF",
    "#34C759",
    "#FF3B30",
    "#FFF",
    "#000",
  ]);

  function walk(dir) {
    let out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) out = out.concat(walk(full));
      else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const violations = [];
  for (const file of walk(mobileDir)) {
    const lines = fs.readFileSync(file, "utf8").split("\n");
    lines.forEach((line, idx) => {
      const matches = line.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (!matches) return;
      const bad = matches.filter((hex) => !allowed.has(hex.toUpperCase()));
      if (bad.length) {
        violations.push(`${path.relative(mobileDir, file)}:${idx + 1} (${bad.join(", ")})`);
      }
    });
  }

  assert.deepEqual(violations, [], `Off-palette hex colors found: ${violations.join("; ")}`);
});

test("6. FloatingGlassTabBar invokes identical hook sequence when keyboard opens and hides", () => {
  const filePath = path.join(mobileDir, "components/FloatingGlassTabBar.tsx");
  const js = ts.transpileModule(fs.readFileSync(filePath, "utf8"), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;

  const stateSlots = [];
  let stateCursor = 0;
  let hookTrace = [];
  const keyboardListeners = {};

  const requireMock = (id) => {
    if (id === "react") {
      return {
        ...React,
        useState: (init) => {
          hookTrace.push("useState");
          const idx = stateCursor++;
          if (!(idx in stateSlots)) {
            stateSlots[idx] = typeof init === "function" ? init() : init;
          }
          return [
            stateSlots[idx],
            (next) => {
              stateSlots[idx] = typeof next === "function" ? next(stateSlots[idx]) : next;
            },
          ];
        },
        useEffect: (fn) => {
          hookTrace.push("useEffect");
          fn();
        },
        useMemo: (fn) => {
          hookTrace.push("useMemo");
          return fn();
        },
      };
    }
    if (id === "react/jsx-runtime") return jsxRuntime;
    if (id === "react-native") {
      return {
        Platform: { OS: "ios", Version: "26.0" },
        StyleSheet: {
          create: (v) => v,
          hairlineWidth: 0.5,
          absoluteFillObject: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
        },
        Keyboard: {
          addListener: (evt, cb) => {
            keyboardListeners[evt] = cb;
            return { remove() {} };
          },
        },
        useWindowDimensions: () => {
          hookTrace.push("useWindowDimensions");
          return { width: 390, height: 844, fontScale: 1 };
        },
        View: createHost("View"),
        Text: createHost("Text"),
        Pressable: createHost("Pressable"),
      };
    }
    if (id === "react-native-safe-area-context") {
      return {
        useSafeAreaInsets: () => {
          hookTrace.push("useSafeAreaInsets");
          return { top: 47, bottom: 34, left: 0, right: 0 };
        },
      };
    }
    if (id === "react-native-reanimated") {
      return {
        __esModule: true,
        default: { View: createHost("AnimatedView") },
        useReducedMotion: () => {
          hookTrace.push("useReducedMotion");
          return false;
        },
        useSharedValue: (v) => {
          hookTrace.push("useSharedValue");
          return { value: v };
        },
        useAnimatedStyle: (fn) => {
          hookTrace.push("useAnimatedStyle");
          return fn();
        },
        withSpring: (v) => v,
      };
    }
    if (id.includes("AppThemeProvider")) {
      return {
        useAppTheme: () => {
          hookTrace.push("useAppTheme");
          return { isDark: false, colors: { primary: "#E91E63" } };
        },
      };
    }
    if (id.includes("theme/theme")) {
      return {
        controlMetrics: { minimumTouchSize: 44 },
        getMobileGlassTokens: () => ({
          activePillBg: "#F2F2F7",
          activePillBorder: "#FFFFFF",
          textSecondary: "#1C1C1E",
        }),
      };
    }
    if (id.includes("utils/haptics")) return { triggerHaptic: () => {} };
    if (id.includes("AdaptiveGlassSurface")) return { AdaptiveGlassSurface: createHost("Glass") };
    if (id.includes("NativePressable")) return { Pressable: createHost("Pressable") };
    throw new Error(`Unexpected require: ${id}`);
  };

  const mod = { exports: {} };
  vm.runInNewContext(
    `(function(exports, require, module) { ${js} })`,
    { console },
  )(mod.exports, requireMock, mod);

  const props = {
    state: { index: 0, routes: [{ key: "r1", name: "MemberHome" }, { key: "r2", name: "MemberMeals" }] },
    descriptors: {
      r1: { options: { title: "Summary" } },
      r2: { options: { title: "Nutrition" } },
    },
    navigation: { emit: () => ({ defaultPrevented: false }), navigate: () => {} },
  };

  // Render 1: keyboard hidden -> renders tab bar
  stateCursor = 0;
  hookTrace = [];
  const treeVisible = mod.exports.FloatingGlassTabBar(props);
  const hooksWhenVisible = [...hookTrace];
  assert.ok(treeVisible != null, "Tab bar renders when keyboard is hidden");
  assert.ok(hooksWhenVisible.includes("useAnimatedStyle"), "useAnimatedStyle ran on visible render");

  // Simulate opening keyboard (triggers setKeyboardVisible(true))
  assert.equal(typeof keyboardListeners.keyboardWillShow, "function");
  keyboardListeners.keyboardWillShow();

  // Render 2: keyboard visible -> returns null, MUST execute exact same hooks in exact same order
  stateCursor = 0;
  hookTrace = [];
  const treeHidden = mod.exports.FloatingGlassTabBar(props);
  const hooksWhenHidden = [...hookTrace];
  assert.equal(treeHidden, null, "Tab bar hides when keyboard is visible");
  assert.deepEqual(
    hooksWhenHidden,
    hooksWhenVisible,
    "FloatingGlassTabBar must invoke identical hooks before returning null on keyboard show",
  );

  // Simulate closing keyboard -> renders tab bar again with identical hooks
  keyboardListeners.keyboardWillHide();
  stateCursor = 0;
  hookTrace = [];
  const treeReopened = mod.exports.FloatingGlassTabBar(props);
  assert.ok(treeReopened != null, "Tab bar reappears when keyboard closes");
  assert.deepEqual(hookTrace, hooksWhenVisible);
});

test("7. Zero deprecated ImageBackground imports remain in frontend/src", () => {
  const srcDir = path.resolve(mobileDir, "../..");
  function walk(dir) {
    let out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "__tests__" || entry.name === "node_modules") continue;
        out = out.concat(walk(full));
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  }

  const hits = [];
  for (const file of walk(srcDir)) {
    const text = fs.readFileSync(file, "utf8");
    if (/\bImageBackground\b/.test(text)) {
      hits.push(path.relative(srcDir, file));
    }
  }
  assert.deepEqual(hits, [], `Deprecated ImageBackground still referenced in: ${hits.join(", ")}`);
});
