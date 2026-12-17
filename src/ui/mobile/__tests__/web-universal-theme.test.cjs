const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const ts = require("typescript");
const babelParser = require("@babel/parser");

const mobileDir = path.resolve(__dirname, "..");
const uiDir = path.resolve(mobileDir, "..");
const srcDir = path.resolve(uiDir, "..");
const webDir = path.join(uiDir, "web");

function walkTsFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function loadTsModule(filePath, mocks = {}, globals = {}) {
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filePath,
  });

  const mod = { exports: {} };
  const customRequire = (specifier) => {
    if (Object.prototype.hasOwnProperty.call(mocks, specifier)) {
      return mocks[specifier];
    }
    const resolved = path.resolve(path.dirname(filePath), specifier);
    for (const candidate of [resolved, `${resolved}.ts`, `${resolved}.tsx`, `${resolved}.js`]) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return loadTsModule(candidate, mocks, globals);
      }
    }
    return require(specifier);
  };

  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: customRequire,
    console,
    setTimeout,
    clearTimeout,
    ...globals,
  };
  vm.runInNewContext(outputText, sandbox, { filename: filePath });
  return mod.exports;
}

function createFakeBrowserEnv() {
  const store = new Map();
  const listeners = new Map();
  const localStorage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
  const win = {
    localStorage,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchStorageEvent(key, newValue) {
      for (const fn of listeners.get("storage") ?? []) {
        fn({ key, newValue });
      }
    },
  };
  return { win, localStorage, store };
}

test("per-user theme storage isolates logins, persists reloads, and syncs across browser windows", () => {
  const env = createFakeBrowserEnv();
  const themeStorage = loadTsModule(
    path.join(srcDir, "theme", "themeStorage.ts"),
    {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
    },
    { window: env.win, globalThis: { window: env.win, localStorage: env.localStorage } }
  );

  themeStorage.resetThemeStorageForTests();

  const userA = themeStorage.resolveThemeUserKey({ id: "user-a", email: "a@gym.com" });
  const userB = themeStorage.resolveThemeUserKey({ id: "user-b", email: "b@gym.com" });
  assert.equal(userA, "id:user-a");
  assert.equal(userB, "id:user-b");

  // User A enables dark mode
  themeStorage.saveThemeMode(userA, "dark");
  assert.equal(themeStorage.loadThemeModeSync(userA), "dark");

  // User B has no saved preference yet — User A's dark mode must NOT leak to User B
  assert.equal(themeStorage.loadThemeModeSync(userB), null);

  // User B explicitly picks light mode; User A still gets dark mode when logging back in
  themeStorage.saveThemeMode(userB, "light");
  assert.equal(themeStorage.loadThemeModeSync(userB), "light");
  assert.equal(themeStorage.loadThemeModeSync(userA), "dark");

  // Cross-window/tab sync for User A
  const received = [];
  const unsubscribe = themeStorage.subscribeThemeStorageSync(userA, (mode) => {
    received.push(mode);
  });

  const nextPayload = JSON.stringify({ users: { [userA]: "light", [userB]: "light" } });
  env.localStorage.setItem(themeStorage.THEME_STORAGE_KEY, nextPayload);
  env.win.dispatchStorageEvent(themeStorage.THEME_STORAGE_KEY, nextPayload);
  assert.deepEqual(received, ["light"]);

  // Updating User B in another tab must NOT trigger an unrelated value for User A
  const payloadOnlyB = JSON.stringify({ users: { [userA]: "light", [userB]: "dark" } });
  env.localStorage.setItem(themeStorage.THEME_STORAGE_KEY, payloadOnlyB);
  env.win.dispatchStorageEvent(themeStorage.THEME_STORAGE_KEY, payloadOnlyB);
  assert.deepEqual(received, ["light", "light"]);

  unsubscribe();
});

test("useFitnessStore hydrates theme per user without cross-account leakage", () => {
  const env = createFakeBrowserEnv();
  const themeStorage = loadTsModule(
    path.join(srcDir, "theme", "themeStorage.ts"),
    {
      "react-native": { Platform: { OS: "web" } },
      "expo-secure-store": {},
    },
    { window: env.win, globalThis: { window: env.win, localStorage: env.localStorage } }
  );
  themeStorage.resetThemeStorageForTests();

  const { useFitnessStore } = loadTsModule(
    path.join(srcDir, "store", "useFitnessStore.ts"),
    {
      "../theme/themeStorage": themeStorage,
      "../data/meals": { meals: [] },
      "../data/workouts": { workoutPlans: [{ id: "plan-1", title: "Plan 1" }] },
      "../services/aiPlanner": { requestAiWorkoutPlan: async () => ({}) },
    },
    { window: env.win, globalThis: { window: env.win, localStorage: env.localStorage } }
  );

  // User A logs in and switches to dark theme
  useFitnessStore.getState().hydrateThemeForUser("id:alice");
  useFitnessStore.getState().setThemeMode("dark");
  assert.equal(useFitnessStore.getState().themeMode, "dark");
  assert.equal(useFitnessStore.getState().darkMode, true);

  // User B logs in — must NOT inherit Alice's dark theme
  useFitnessStore.getState().hydrateThemeForUser("id:bob");
  assert.equal(useFitnessStore.getState().themeMode, "light");
  assert.equal(useFitnessStore.getState().darkMode, false);

  // Alice logs back in — her dark theme is restored automatically
  useFitnessStore.getState().hydrateThemeForUser("id:alice");
  assert.equal(useFitnessStore.getState().themeMode, "dark");
  assert.equal(useFitnessStore.getState().darkMode, true);

  // External tab change syncs immediately
  useFitnessStore.getState().applyExternalThemeMode("light");
  assert.equal(useFitnessStore.getState().themeMode, "light");
  assert.equal(useFitnessStore.getState().darkMode, false);
});

test("universal web UI guard: zero forced dark screens, zero static dark Member pages, and valid syntax across ui/web", () => {
  const webFiles = walkTsFiles(webDir);
  assert.ok(webFiles.length > 50, "Expected web UI files to be scanned");

  const forcedDarkScreens = [];
  const staticDarkMemberPalette = [];
  const unthemedMemberPages = [];
  const staticPalettePages = [];
  const hardcodedLightPlaceholder = [];
  const parseErrors = [];

  for (const file of webFiles) {
    const rel = path.relative(webDir, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf8");

    if (/<Screen[^>]*\bdark\b/.test(content)) {
      forcedDarkScreens.push(rel);
    }
    if (/const\s+C\s*=\s*getMemberC\s*\(\s*darkThemeColors\s*\)/.test(content)) {
      staticDarkMemberPalette.push(rel);
    }
    if (/placeholderTextColor=["']#F2F2F7["']/i.test(content)) {
      hardcodedLightPlaceholder.push(rel);
    }
    if (
      rel === "pages/member/MemberTrainerScreenView.tsx" &&
      (/backgroundColor:\s*["']#1C1C1E["']/i.test(content) || /color:\s*["']#F2F2F7["']/i.test(content))
    ) {
      unthemedMemberPages.push(`${rel} (hardcoded dark surface/text)`);
    }
    if (
      rel.startsWith("pages/member/") &&
      content.includes("StyleSheet.create") &&
      !content.includes("useAppTheme")
    ) {
      unthemedMemberPages.push(rel);
    }
    if (
      (rel.startsWith("pages/") || rel.startsWith("styles/pages/")) &&
      /\bpalette\.(white|text|dark|border|muted|subtle)\b/.test(content)
    ) {
      staticPalettePages.push(rel);
    }

    try {
      babelParser.parse(content, {
        sourceType: "module",
        plugins: ["typescript", "jsx"],
      });
    } catch (err) {
      parseErrors.push(`${rel}: ${err.message}`);
    }
  }

  assert.deepEqual(forcedDarkScreens, [], `Found forced <Screen dark>: ${forcedDarkScreens.join(", ")}`);
  assert.deepEqual(
    staticDarkMemberPalette,
    [],
    `Found static dark getMemberC(darkThemeColors): ${staticDarkMemberPalette.join(", ")}`
  );
  assert.deepEqual(
    unthemedMemberPages,
    [],
    `Found Member web pages with StyleSheet.create lacking useAppTheme: ${unthemedMemberPages.join(", ")}`
  );
  assert.deepEqual(
    staticPalettePages,
    [],
    `Found static palette.* usage in web pages/styles: ${staticPalettePages.join(", ")}`
  );
  assert.deepEqual(
    hardcodedLightPlaceholder,
    [],
    `Found hardcoded placeholderTextColor="#F2F2F7" in web UI: ${hardcodedLightPlaceholder.join(", ")}`
  );
  assert.deepEqual(parseErrors, [], `Syntax errors in web UI files:\n${parseErrors.join("\n")}`);
});

test("app-wide branding & icon guard: zero Ask Gemini UI elements and zero sparkles icons across mobile, web, and owner site", () => {
  const repoRoot = path.resolve(srcDir, "..", "..");
  const scanRoots = [
    srcDir,
    path.join(repoRoot, "pulsefit-owner-site", "src"),
  ];

  function walkCode(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "__tests__") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkCode(full, out);
      else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
    }
    return out;
  }

  const geminiHits = [];
  const sparkleHits = [];

  for (const root of scanRoots) {
    for (const file of walkCode(root)) {
      const rel = path.relative(repoRoot, file).replace(/\\/g, "/");
      const content = fs.readFileSync(file, "utf8");
      if (/\b(Ask Gemini|floatingGemini|geminiPill|geminiText)\b/i.test(content)) {
        geminiHits.push(rel);
      }
      if (/sparkles|SparkleIcon|SparklesSvg|✨/i.test(content)) {
        sparkleHits.push(rel);
      }
    }
  }

  assert.deepEqual(geminiHits, [], `Found leftover Ask Gemini UI references: ${geminiHits.join(", ")}`);
  assert.deepEqual(sparkleHits, [], `Found leftover sparkles icons: ${sparkleHits.join(", ")}`);
});
