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

const ALLOWED_BASE_HEX = new Set([
  "#F2F2F7",
  "#FFFFFF",
  "#FFF",
  "#000000",
  "#000",
  "#1C1C1E",
  "#E91E63",
  "#007AFF",
  "#34C759",
  "#FF3B30",
]);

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

function getElementName(el) {
  if (!el || !el.type) return "";
  if (typeof el.type === "string") return el.type;
  return el.type.displayName || el.type.name || "";
}

function walkElements(node, visit) {
  if (node == null || typeof node === "boolean") return;
  if (Array.isArray(node)) {
    for (const child of node) walkElements(child, visit);
    return;
  }
  if (typeof node === "object" && "type" in node) {
    if (typeof node.type === "function" && !node.type.displayName) {
      walkElements(node.type(node.props), visit);
      return;
    }
    visit(node);
    if (node.props && "children" in node.props) {
      walkElements(node.props.children, visit);
    }
  }
}

function findAll(tree, predicate) {
  const out = [];
  walkElements(tree, (el) => {
    if (predicate(el)) out.push(el);
  });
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
  if (
    typeof node === "object" &&
    "type" in node &&
    typeof node.type === "function" &&
    !node.type.displayName
  ) {
    collectText(node.type(node.props), out);
    return out;
  }
  if (typeof node === "object" && node.props) {
    collectText(node.props.children, out);
  }
  return out;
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

function createNativeMock({ width = 390, height = 844 } = {}) {
  const Pressable = (props) => {
    const resolvedStyle =
      typeof props?.style === "function" ? props.style({ pressed: false }) : props?.style;
    return React.createElement("Pressable", { ...props, style: resolvedStyle }, props?.children);
  };
  Pressable.displayName = "Pressable";

  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Image: createHostComponent("Image"),
    Platform: { OS: "ios", Version: "26.0", select: (o) => o.ios ?? o.default },
    Pressable,
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: {
      create: (s) => s,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
      flatten: flattenStyle,
    },
    Text: createHostComponent("Text"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width, height, fontScale: 1 }),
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

function loadPoseEngine() {
  return compileModule(path.join(srcDir, "services/poseAnalysisEngine.ts"), () => ({}));
}

function loadCoachScreen({ isDark = false, width = 390 } = {}) {
  const runner = createHookRunner();
  const rn = createNativeMock({ width });
  const colorsMod = compileModule(path.join(srcDir, "theme/colors.ts"), () => ({}));
  const activeColors = isDark ? colorsMod.darkThemeColors : colorsMod.lightThemeColors;
  const themeMod = compileModule(path.join(mobileDir, "theme/theme.ts"), (id) => {
    if (id === "react-native") return rn;
    if (id.includes("colors")) return colorsMod;
    return {};
  });

  const stylesMod = compileModule(
    path.join(mobileDir, "styles/screens/member/MemberWorkoutCoachScreen.styles.ts"),
    (id) => {
      if (id === "react-native") return rn;
      if (id.includes("adaptPageStyles")) return { adaptPageStyles: (s) => s };
      if (id.includes("theme/theme")) return themeMod;
      return {};
    },
  );

  const viewMod = compileModule(
    path.join(mobileDir, "screens/member/MemberWorkoutCoachScreen.tsx"),
    (id) => {
      if (id === "react") return runner.runtime;
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "expo-camera") return { CameraView: createHostComponent("CameraView") };
      if (id === "react-native-svg") {
        return {
          __esModule: true,
          default: createHostComponent("Svg"),
          Svg: createHostComponent("Svg"),
          Circle: createHostComponent("Circle"),
          Line: createHostComponent("Line"),
        };
      }
      if (id.includes("NativePressable")) return { Pressable: rn.Pressable };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ isDark, colors: activeColors }) };
      }
      if (id.includes("theme/theme")) return themeMod;
      if (id.includes("MemberWorkoutCoachScreen.styles")) return stylesMod;
      if (id.includes("services/api/client")) {
        return { getApiErrorMessage: (e) => (typeof e === "string" ? e : e?.message ?? "Error") };
      }
      if (id.endsWith(".jpg") || id.endsWith(".png")) return 1;
      return {};
    },
  );

  return { viewMod, styles: stylesMod.createStyles(activeColors), activeColors, runner };
}

function makeExercises() {
  return [
    { name: "Lat Pulldown", group: "Back", sets: 4, reps: "10-12", rest: "60s", equipment: "Cable", image: 1 },
    { name: "Barbell Row", group: "Back", sets: 4, reps: "8-10", rest: "90s", equipment: "Barbell", image: 2 },
    { name: "Seated Cable Row", group: "Back", sets: 3, reps: "12", rest: "60s", equipment: "Cable", image: 3 },
    { name: "Single Arm DB Row", group: "Back", sets: 3, reps: "12", rest: "60s", equipment: "Dumbbell", image: 4 },
    { name: "Face Pull", group: "Rear Delts", sets: 3, reps: "15", rest: "45s", equipment: "Rope", image: 5 },
    { name: "Back Extension", group: "Lower Back", sets: 3, reps: "15", rest: "60s", equipment: "Bench", image: 6 },
  ];
}

function makeView3Props(viewMod, styles, overrides = {}) {
  const exercises = overrides.exercises ?? makeExercises();
  const index = overrides.index ?? 0;
  const exercise = exercises[index];
  const time = (v) =>
    `${Math.floor(v / 60).toString().padStart(2, "0")}:${(v % 60).toString().padStart(2, "0")}`;

  const Skeleton = (p) =>
    viewMod.SkeletonView({
      model: p.landmarks?.length
        ? {
            kind: "view1",
            props: {
              s: styles,
              CONNECTIONS: [[11, 12]],
              landmarks: p.landmarks,
              x: (pt) => pt.x * 640,
              y: (pt) => pt.y * 410,
            },
          }
        : null,
    });
  const Angle = (p) => viewMod.AngleView({ model: { kind: "view1", props: { s: styles, ...p } } });
  const Phases = (p) =>
    viewMod.PhasesView({
      model: {
        kind: "view1",
        props: { s: styles, items: ["Setup", "Eccentric", "Concentric", "Top Position"], ...p },
      },
    });
  const Metric = (p) => viewMod.MetricView({ model: { kind: "view1", props: { s: styles, ...p } } });
  const Queue = (p) => viewMod.QueueView({ model: { kind: "view1", props: { s: styles, ...p } } });
  const Check = (p) => viewMod.CheckView({ model: { kind: "view1", props: { s: styles, ...p } } });
  const Tip = (p) => viewMod.TipView({ model: { kind: "view1", props: { s: styles, ...p } } });

  return {
    navigation: { goBack: () => {} },
    workout: { workout_plan_uuid: "plan-back-1", workout_plan_name: "Back Workout" },
    setNumber: 1,
    exercise,
    index,
    exercises,
    time,
    elapsed: 7,
    setPaused: () => {},
    paused: false,
    detector: "READY",
    cameraOpen: false,
    closeCamera: () => {},
    facing: "front",
    Skeleton,
    pose: { status: "idle", landmarks: [], error: null },
    reps: 0,
    target: 12,
    analysis: {
      repetitions: 0,
      phase: "waiting",
      fullBodyVisible: false,
      formScore: 0,
      confidence: 0,
      jointAngles: {},
      rangeOfMotion: 0,
      tempoSeconds: null,
      balance: 0,
      stability: 0,
      framesProcessed: 0,
      feedback: ["Position your full body in the camera frame."],
      provider: null,
    },
    quality: "Waiting",
    rom: 0,
    Angle,
    back: 0,
    hip: 0,
    score: 0,
    openCamera: () => {},
    setFacing: () => {},
    setTracking: () => {},
    tracking: true,
    setAnalysis: () => {},
    engine: {
      current: {
        confirmManualRep: () => ({ repetitions: 1 }),
        undoManualRep: () => ({ repetitions: 0 }),
      },
    },
    rest: 0,
    nextIndex: null,
    setRest: () => {},
    Phases,
    complete: { isPending: false, error: null },
    completeSet: () => {},
    Metric,
    fatigue: "Low",
    doneSets: 1,
    totalSets: 20,
    Queue,
    sets: { 0: 0, 1: 4 },
    goTo: () => {},
    Check,
    Tip,
    ...overrides,
  };
}

// ============================================================================
// 1. ExerciseAnalysisEngine Manual Rep Increment & Undo Clamping
// ============================================================================

test("1. ExerciseAnalysisEngine confirmManualRep increments and undoManualRep decrements safely clamped at 0", () => {
  const { ExerciseAnalysisEngine } = loadPoseEngine();
  const engine = new ExerciseAnalysisEngine("Lat Pulldown");

  assert.equal(engine.snapshot().repetitions, 0);
  // Undo at 0 must clamp safely at 0
  assert.equal(engine.undoManualRep().repetitions, 0);

  // Confirm manual reps increments cleanly
  assert.equal(engine.confirmManualRep(1000).repetitions, 1);
  assert.equal(engine.confirmManualRep(2500).repetitions, 2);
  assert.equal(engine.snapshot().tempoSeconds, 1.5);

  // Undo decrements step-by-step and clamps at 0
  assert.equal(engine.undoManualRep().repetitions, 1);
  assert.equal(engine.undoManualRep().repetitions, 0);
  assert.equal(engine.undoManualRep().repetitions, 0);
});

// ============================================================================
// 2. Guided Mode (Default Mobile Active Workout Layout & Interactions)
// ============================================================================

test("2. Mobile Active Workout Guided Mode renders compact single-row header, hero card, rep stepper, expandable queue, and collapsible insights", () => {
  const { viewMod, styles, runner } = loadCoachScreen({ isDark: false });
  let backCalls = 0;
  let openCamCalls = 0;
  let completeCalls = 0;
  const goToCalls = [];
  const analysisUpdates = [];
  let manualAdded = 0;
  let manualUndone = 0;

  const props = makeView3Props(viewMod, styles, {
    navigation: { goBack: () => { backCalls += 1; } },
    openCamera: () => { openCamCalls += 1; },
    completeSet: () => { completeCalls += 1; },
    goTo: (i) => goToCalls.push(i),
    setAnalysis: (next) => analysisUpdates.push(next),
    engine: {
      current: {
        confirmManualRep: () => {
          manualAdded += 1;
          return { repetitions: manualAdded };
        },
        undoManualRep: () => {
          manualUndone += 1;
          return { repetitions: 0 };
        },
      },
    },
  });

  let tree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props } }),
  );
  let texts = collectText(tree);

  // Single-row compact top bar with >= 44pt targets
  const backBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Go back to workout plan")[0];
  const pauseBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Pause workout")[0];
  assert.ok(backBtn && pauseBtn, "Top bar Back and Pause buttons must render");
  assert.ok(flattenStyle(backBtn.props.style).minHeight >= 44, "Back button must be >= 44pt");
  assert.ok(flattenStyle(pauseBtn.props.style).minHeight >= 44, "Pause button must be >= 44pt");
  backBtn.props.onPress();
  assert.equal(backCalls, 1);

  // Session header & hero exercise card visible above the fold
  assert.ok(texts.includes("ACTIVE WORKOUT"));
  assert.ok(texts.includes("Back Workout"));
  assert.ok(texts.includes("Exercise 1 of 6"));
  assert.ok(texts.includes("1/20 sets"));
  assert.ok(texts.includes("Lat Pulldown"));
  assert.ok(texts.includes("Back • Cable • Rest 60s"));
  assert.ok(texts.includes("Target: 10-12 reps"));
  assert.ok(texts.includes("Set 1") && texts.includes("Set 4"));
  assert.ok(texts.includes("Complete Set 1"));

  // Guided mode must NOT mount CameraView or desktop overlapping angle boxes
  assert.equal(findAll(tree, (el) => getElementName(el) === "CameraView").length, 0);
  assert.ok(!texts.includes("JOINT TRACKING"));
  assert.ok(!texts.includes("CAMERA BASED FORM ANALYSIS"));

  // Start Camera Analysis pill triggers openCamera
  const startCamBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Start Camera Analysis")[0];
  assert.ok(startCamBtn);
  startCamBtn.props.onPress();
  assert.equal(openCamCalls, 1);

  // Rep stepper: Decrease disabled at 0, Add calls confirmManualRep
  const decBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Decrease reps")[0];
  const incBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Add one rep")[0];
  assert.equal(decBtn.props.disabled, true, "Decrease reps must be disabled at 0");
  assert.ok(flattenStyle(incBtn.props.style).height >= 44, "Rep stepper button must be >= 44pt");
  incBtn.props.onPress();
  assert.equal(manualAdded, 1);
  assert.equal(analysisUpdates.length, 1);

  // When reps > 0, Decrease calls undoManualRep
  const treeWithReps = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({
      model: { kind: "view3", props: { ...props, reps: 3 } },
    }),
  );
  const activeDecBtn = findAll(treeWithReps, (el) => el.props?.accessibilityLabel === "Decrease reps")[0];
  assert.equal(activeDecBtn.props.disabled, false);
  activeDecBtn.props.onPress();
  assert.equal(manualUndone, 1);

  // Primary Action Bar: Prev disabled on exercise 0, Complete Set >= 52pt, Next calls goTo(1)
  const prevBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Previous exercise")[0];
  const completeBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Complete Set")[0];
  const nextBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Next exercise")[0];
  assert.equal(prevBtn.props.disabled, true);
  assert.ok(flattenStyle(completeBtn.props.style).minHeight >= 52, "Primary Complete Set CTA must be >= 52pt");
  completeBtn.props.onPress();
  assert.equal(completeCalls, 1);
  nextBtn.props.onPress();
  assert.equal(goToCalls.at(-1), 1);

  // Workout Queue shows first 5 exercises and expands cleanly to show 6th
  assert.ok(texts.includes("Face Pull"), "5th exercise should be visible");
  assert.ok(!texts.includes("Back Extension"), "6th exercise should stay folded behind View all toggle");
  const viewAllBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "View all 6 exercises")[0];
  assert.ok(viewAllBtn);
  assert.ok(flattenStyle(viewAllBtn.props.style).minHeight >= 44);
  viewAllBtn.props.onPress();
  tree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props } }),
  );
  texts = collectText(tree);
  assert.ok(texts.includes("Back Extension"), "6th exercise must appear after expanding queue");
  const sixthRow = findAll(
    tree,
    (el) => el.props?.accessibilityLabel === "Select exercise 6: Back Extension",
  )[0];
  assert.ok(sixthRow);
  sixthRow.props.onPress();
  assert.equal(goToCalls.at(-1), 5);

  // Form Insights & Coaching is collapsed by default in Guided Mode, expands on tap
  assert.ok(!texts.includes("MOVEMENT PHASES"), "Form insights should start collapsed in Guided Mode");
  const insightsToggle = findAll(
    tree,
    (el) => el.props?.accessibilityLabel === "Toggle form insights and coaching tips",
  )[0];
  assert.ok(insightsToggle);
  insightsToggle.props.onPress();
  tree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props } }),
  );
  texts = collectText(tree);
  assert.ok(texts.includes("MOVEMENT PHASES"));
  assert.ok(texts.includes("SESSION METRICS"));
  assert.ok(texts.includes("FORM CHECKLIST"));
  assert.ok(texts.includes("QUICK TIPS"));
  assert.ok(!texts.includes("JOINT TRACKING"), "Joint angles stay hidden while camera is closed");
});

// ============================================================================
// 3. Interactive Paused Banner, Rest Timer Card, and Final Set Finish Workout
// ============================================================================

test("3. Paused banner provides one-tap Resume, Rest Timer supports +15s & Skip, and final set displays Finish Workout", () => {
  const { viewMod, styles, runner } = loadCoachScreen({ isDark: false });

  // A. Paused state
  let pausedState = true;
  const pausedProps = makeView3Props(viewMod, styles, {
    paused: true,
    setPaused: (updater) => {
      pausedState = typeof updater === "function" ? updater(pausedState) : updater;
    },
  });
  const pausedTree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props: pausedProps } }),
  );
  const pausedTexts = collectText(pausedTree);
  assert.ok(pausedTexts.includes("Workout Paused"));
  assert.ok(pausedTexts.includes("Paused"), "Complete button should show Paused when paused");
  const resumeBannerBtn = findAll(
    pausedTree,
    (el) => el.props?.accessibilityLabel === "Resume active workout",
  )[0];
  assert.ok(resumeBannerBtn, "Paused banner must include one-tap Resume button");
  assert.equal(flattenStyle(resumeBannerBtn.props.style).backgroundColor, "#34C759");
  resumeBannerBtn.props.onPress();
  assert.equal(pausedState, false);

  const disabledCompleteWhenPaused = findAll(
    pausedTree,
    (el) => el.props?.accessibilityLabel === "Complete Set",
  )[0];
  assert.equal(disabledCompleteWhenPaused.props.disabled, true);

  // B. Rest Timer state
  let restValue = 60;
  const restProps = makeView3Props(viewMod, styles, {
    rest: 60,
    nextIndex: 1,
    setRest: (updater) => {
      restValue = typeof updater === "function" ? updater(restValue) : updater;
    },
  });
  const restTree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props: restProps } }),
  );
  const restTexts = collectText(restTree);
  assert.ok(restTexts.includes("REST TIMER"));
  assert.ok(restTexts.includes("01:00"));
  assert.ok(restTexts.includes("Up next: Barbell Row"));
  assert.ok(restTexts.includes("Resting (01:00)"));

  const addRestBtn = findAll(restTree, (el) => el.props?.accessibilityLabel === "Add 15 seconds rest")[0];
  const skipRestBtn = findAll(restTree, (el) => el.props?.accessibilityLabel === "Skip rest timer")[0];
  assert.ok(addRestBtn && skipRestBtn);
  addRestBtn.props.onPress();
  assert.equal(restValue, 75, "+15s must add 15 seconds to rest countdown");
  skipRestBtn.props.onPress();
  assert.equal(restValue, 0, "Skip Rest must reset rest timer to 0");

  // C. Final set of final exercise -> Finish Workout
  let finished = 0;
  const finalProps = makeView3Props(viewMod, styles, {
    index: 5,
    setNumber: 3, // Back Extension has 3 sets
    completeSet: () => { finished += 1; },
  });
  const finalTree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props: finalProps } }),
  );
  const finishBtn = findAll(finalTree, (el) => el.props?.accessibilityLabel === "Finish Workout")[0];
  assert.ok(finishBtn, "Final set of final exercise must display Finish Workout button");
  assert.equal(flattenStyle(finishBtn.props.style).backgroundColor, "#34C759");
  finishBtn.props.onPress();
  assert.equal(finished, 1);
});

// ============================================================================
// 4. AI Form Camera Mode HUD, Controls, Auto-Expanded Insights & Close Camera
// ============================================================================

test("4. AI Form Camera Mode renders dark viewfinder, non-overlapping HUD, Coach Feedback, Joint Tracking, and Close button", () => {
  const { viewMod, styles, runner } = loadCoachScreen({ isDark: true });
  let closed = 0;
  let facingState = "front";
  let trackingState = true;

  const camProps = makeView3Props(viewMod, styles, {
    cameraOpen: true,
    detector: "LIVE",
    reps: 6,
    target: 12,
    rom: 82,
    back: 18,
    hip: 162,
    score: 88,
    quality: "Great Form",
    analysis: {
      repetitions: 6,
      phase: "extended",
      fullBodyVisible: true,
      formScore: 88,
      confidence: 92,
      jointAngles: { primary: 162 },
      rangeOfMotion: 38,
      tempoSeconds: 2.1,
      balance: 90,
      stability: 91,
      framesProcessed: 42,
      feedback: ["Good form. Keep the movement smooth and controlled."],
      provider: "mediapipe",
    },
    closeCamera: () => { closed += 1; },
    setFacing: (fn) => { facingState = fn(facingState); },
    setTracking: (fn) => { trackingState = fn(trackingState); },
  });

  const tree = runner.run(() =>
    viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view3", props: camProps } }),
  );
  const texts = collectText(tree);

  // CameraView renders inside dark stage
  assert.equal(findAll(tree, (el) => getElementName(el) === "CameraView").length, 1);
  assert.equal(styles.stage.backgroundColor, "#000000");

  // Non-overlapping top HUD pills
  assert.ok(texts.includes("REPS") && texts.includes("6/12"));
  assert.ok(texts.includes("ROM") && texts.includes("82%"));
  assert.ok(texts.includes("LIVE"));

  // Coach Feedback strip cleanly rendered
  assert.ok(texts.includes("Great form!"));
  assert.ok(texts.includes("Good form. Keep the movement smooth and controlled."));

  // Auto-expanded Form Insights shows JOINT TRACKING
  assert.ok(texts.includes("JOINT TRACKING"));
  assert.ok(texts.includes("Back Angle") && texts.includes("18°"));
  assert.ok(texts.includes("Hip Angle") && texts.includes("162°"));
  assert.ok(texts.includes("Position") && texts.includes("Full"));

  // Camera controls work
  const switchBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Switch camera")[0];
  const trackBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Stop movement tracking")[0];
  const closeBtn = findAll(tree, (el) => el.props?.accessibilityLabel === "Close AI form camera")[0];
  assert.ok(switchBtn && trackBtn && closeBtn);

  switchBtn.props.onPress();
  assert.equal(facingState, "back");
  trackBtn.props.onPress();
  assert.equal(trackingState, false);
  closeBtn.props.onPress();
  assert.equal(closed, 1);
});

// ============================================================================
// 5. Light & Dark Themes, Error View Navigation, 8-Color Palette & Dual-UI Isolation
// ============================================================================

test("5. Active Workout supports Light & Dark themes, Error Back action, strict 8-color palette, and Dual-UI isolation", () => {
  // Light vs Dark styles
  const light = loadCoachScreen({ isDark: false });
  const dark = loadCoachScreen({ isDark: true });

  assert.equal(light.styles.screen.backgroundColor, "#F2F2F7");
  assert.equal(light.styles.exerciseCard.backgroundColor, "#FFFFFF");
  assert.equal(light.styles.title.color, "#000000");
  assert.equal(light.styles.stage.backgroundColor, "#000000");

  assert.equal(dark.styles.screen.backgroundColor, "#000000");
  assert.equal(dark.styles.exerciseCard.backgroundColor, "#1C1C1E");
  assert.equal(dark.styles.title.color, "#FFFFFF");
  assert.equal(dark.styles.stage.backgroundColor, "#000000");

  // Loading & unavailable views
  const v1 = light.runner.run(() =>
    light.viewMod.MemberWorkoutSessionScreenView({ model: { kind: "view1", props: {} } }),
  );
  assert.ok(collectText(v1).includes("Preparing your active workout..."));

  let wentBack = 0;
  const v2 = light.runner.run(() =>
    light.viewMod.MemberWorkoutSessionScreenView({
      model: {
        kind: "view2",
        props: { query: { error: null }, navigation: { goBack: () => { wentBack += 1; } } },
      },
    }),
  );
  const backBtn = findAll(v2, (el) => el.props?.accessibilityLabel === "Back to Workouts")[0];
  assert.ok(backBtn, "Unavailable state must offer Back to Workouts button");
  backBtn.props.onPress();
  assert.equal(wentBack, 1);

  // Source-level checks: 8-color base hex palette, no <Screen dark, Dual-UI isolation
  const files = [
    path.join(mobileDir, "screens/member/MemberWorkoutCoachScreen.tsx"),
    path.join(mobileDir, "styles/screens/member/MemberWorkoutCoachScreen.styles.ts"),
  ];
  for (const file of files) {
    const src = fs.readFileSync(file, "utf8");
    assert.ok(!src.includes("<Screen dark"), `${path.basename(file)} must not force <Screen dark`);
    assert.ok(!/\b(useQuery|useMutation|apiClient)\b/.test(src), `${path.basename(file)} must preserve Dual-UI isolation`);

    const hexes = src.match(/#[0-9A-Fa-f]{3,8}\b/g) || [];
    for (const hex of hexes) {
      assert.ok(
        ALLOWED_BASE_HEX.has(hex.toUpperCase()),
        `Unexpected non-palette hex ${hex} in ${path.basename(file)}`,
      );
    }
  }
});
