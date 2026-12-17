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
  const refs = [];
  let stateIndex = 0;
  let refIndex = 0;
  const runtime = {
    useState(initial) {
      const idx = stateIndex++;
      if (!(idx in states)) {
        states[idx] = typeof initial === "function" ? initial() : initial;
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
        },
      ];
    },
    useMemo(fn) {
      return fn();
    },
    useCallback(fn) {
      return fn;
    },
    useRef(initial) {
      const idx = refIndex++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
    useEffect() {},
  };
  return {
    runtime,
    run(fn) {
      stateIndex = 0;
      refIndex = 0;
      return fn();
    },
  };
}

function renderTree(node) {
  if (node == null || typeof node === "boolean" || typeof node === "string" || typeof node === "number") {
    return node;
  }
  if (Array.isArray(node)) {
    return node.map(renderTree);
  }
  if (typeof node.type === "function") {
    return renderTree(node.type(node.props ?? {}));
  }
  if (node.props && "children" in node.props) {
    return { ...node, props: { ...node.props, children: renderTree(node.props.children) } };
  }
  return node;
}

function collectText(node, out = []) {
  if (node == null || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, out);
    return out;
  }
  if (node.props && "children" in node.props) {
    collectText(node.props.children, out);
  }
  if (typeof node.props?.title === "string") out.push(node.props.title);
  if (typeof node.props?.label === "string") out.push(node.props.label);
  if (typeof node.props?.value === "string") out.push(node.props.value);
  return out;
}

function findNodes(node, predicate, out = []) {
  if (node == null || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, out);
    return out;
  }
  if (predicate(node)) out.push(node);
  if (node.props && "children" in node.props) {
    findNodes(node.props.children, predicate, out);
  }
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
  const sandbox = {
    module: mod,
    exports: mod.exports,
    require: resolver,
    console,
  };
  vm.runInNewContext(outputText, sandbox, { filename: filePath });
  return mod.exports;
}

function createRnMock() {
  return {
    ActivityIndicator: createHostComponent("ActivityIndicator"),
    Image: createHostComponent("Image"),
    Linking: { openURL: async () => {} },
    Modal: createHostComponent("Modal"),
    Pressable: createHostComponent("Pressable"),
    RefreshControl: createHostComponent("RefreshControl"),
    ScrollView: createHostComponent("ScrollView"),
    StyleSheet: { create: (styles) => styles, hairlineWidth: 1 },
    Text: createHostComponent("Text"),
    TextInput: createHostComponent("TextInput"),
    View: createHostComponent("View"),
    useWindowDimensions: () => ({ width: 1280, height: 900 }),
    Platform: { OS: "web" },
  };
}

const colorsMod = compileTs(path.join(srcDir, "theme/colors.ts"), () => ({}));

test("Web MemberTrainerScreenView removes Message Trainer & Video Call and shows only custom trainer plans under Assigned Workout & Diet Plans", () => {
  const runner = createHookRunner();
  const rn = createRnMock();
  const webTrainerMod = compileTs(
    path.join(uiDir, "web/pages/member/MemberTrainerScreenView.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id === "@react-navigation/native") return { useNavigation: () => ({ navigate: () => {} }) };
      if (id.includes("components/Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("components/member")) {
        return { ErrorState: createHostComponent("ErrorState"), LoadingSkeleton: createHostComponent("LoadingSkeleton") };
      }
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      if (id.includes("AppThemeProvider")) {
        return { useAppTheme: () => ({ colors: colorsMod.lightThemeColors, isDark: false }) };
      }
      return {};
    },
  );

  const baseProps = {
    queryRefresh: () => undefined,
    query: {
      isLoading: false,
      isRefetching: false,
      error: null,
      refetch: () => {},
      data: {
        trainer_name: "Trainer Rohit",
        email: "rohit@gym.com",
        phone: "+91 98765-43210",
        assigned_workout_plans: [],
        assigned_meal_plans: [],
        average_rating: 4.5,
        total_reviews: 2,
        active_clients: 2,
      },
    },
    dashboardQuery: { data: null },
    profileQuery: { data: null },
    feedbackQuery: { data: null, refetch: () => {} },
    saveFeedback: { isPending: false, isSuccess: false, error: null },
    rating: 5,
    setRating: () => {},
    feedbackOption: null,
    setFeedbackOption: () => {},
    customFeedback: "",
    setCustomFeedback: () => {},
    submitFeedback: () => {},
    navigation: { navigate: () => {} },
  };

  // Case 1: Only PulseFit Default workout & diet exist (trainer assigned NONE)
  const defaultOnlyTree = renderTree(
    runner.run(() =>
      webTrainerMod.MemberTrainerScreenView({
        model: {
          kind: "view1",
          props: {
            ...baseProps,
            workoutsQuery: {
              isLoading: false,
              refetch: () => {},
              data: [
                {
                  workout_plan_uuid: "def-w1",
                  workout_plan_name: "Full Body Foundation Workout",
                  is_default_plan: true,
                  workout_source: "default",
                  is_assigned_today: true,
                  program_name: "Full Body 3x",
                  goal: "Strength",
                  level: "Beginner",
                },
              ],
            },
            mealsQuery: {
              isLoading: false,
              refetch: () => {},
              data: [
                {
                  meal_plan_uuid: "def-m1",
                  meal_plan_name: "PulseFit Full Body Foundation Plan",
                  is_default_plan: true,
                  meal_source: "default",
                  calories_per_day: 1888,
                  water_target_ml: 3500,
                },
              ],
            },
          },
        },
      }),
    ),
  );

  const defaultLabels = findNodes(defaultOnlyTree, (n) => typeof n.props?.accessibilityLabel === "string").map(
    (n) => n.props.accessibilityLabel,
  );
  assert.ok(!defaultLabels.includes("Message Trainer"), "Message Trainer button must be removed");
  assert.ok(!defaultLabels.includes("Video Call"), "Video Call button must be removed");

  const defaultTexts = collectText(defaultOnlyTree);
  assert.ok(
    defaultTexts.includes("No custom plans assigned by your trainer yet"),
    "Assigned Workout & Diet Plans must show empty state when trainer has not assigned custom plans",
  );
  assert.ok(
    defaultTexts.includes("Currently Using: PulseFit Default"),
    "Active PulseFit Default fallback summary must be shown separately",
  );
  assert.ok(
    defaultLabels.some((l) => l.includes("Active PulseFit Default Workout: Full Body Foundation Workout")),
    "Active PulseFit Default workout must be visible in the fallback summary",
  );
  assert.ok(
    defaultLabels.some((l) => l.includes("Active PulseFit Default Diet: PulseFit Full Body Foundation Plan")),
    "Active PulseFit Default diet must be visible in the fallback summary",
  );
  assert.ok(
    !defaultLabels.some((l) => l.includes("Full Body Foundation Workout - PROGRESSIVE")),
    "Default workout must NOT appear as a trainer-assigned card",
  );

  // Case 2: Trainer HAS assigned custom workout & custom diet
  const customTree = renderTree(
    runner.run(() =>
      webTrainerMod.MemberTrainerScreenView({
        model: {
          kind: "view1",
          props: {
            ...baseProps,
            workoutsQuery: {
              isLoading: false,
              refetch: () => {},
              data: [
                {
                  workout_plan_uuid: "tr-w1",
                  workout_plan_name: "Coach Rohit Hypertrophy Push",
                  is_default_plan: false,
                  workout_source: "trainer",
                  goal: "Hypertrophy",
                  level: "Intermediate",
                },
              ],
            },
            mealsQuery: {
              isLoading: false,
              refetch: () => {},
              data: [
                {
                  meal_plan_uuid: "tr-m1",
                  meal_plan_name: "Coach High-Protein Lean Bulk",
                  is_default_plan: false,
                  meal_source: "trainer",
                  calories_per_day: 2450,
                  water_target_ml: 4000,
                },
              ],
            },
          },
        },
      }),
    ),
  );
  const customTexts = collectText(customTree);
  assert.ok(customTexts.includes("Coach Rohit Hypertrophy Push"));
  assert.ok(customTexts.includes("Coach High-Protein Lean Bulk"));
  assert.ok(customTexts.join("").includes("2 Total Plans"));
  assert.ok(
    !customTexts.includes("Currently Using: PulseFit Default"),
    "PulseFit Default fallback card should hide once trainer assigns both custom workout and diet",
  );
});

test("Mobile MemberTrainerScreenView removes Chat & Video Call buttons and filters default plans out of trainer plans", () => {
  const mobileSource = fs.readFileSync(
    path.join(mobileDir, "screens/member/MemberFeatureScreens.tsx"),
    "utf8",
  );
  const start = mobileSource.indexOf("export function MemberTrainerScreenView");
  const end = mobileSource.indexOf("export function ", start + 40);
  const trainerSection = mobileSource.slice(start, end > start ? end : undefined);

  assert.ok(!trainerSection.includes('accessibilityLabel="Chat with Trainer"'), "Mobile Chat button must be removed");
  assert.ok(!trainerSection.includes('accessibilityLabel="Video Call"'), "Mobile Video Call button must be removed");
  assert.ok(trainerSection.includes("isCustomTrainerWorkout"), "Mobile must filter custom trainer workouts");
  assert.ok(trainerSection.includes("isCustomTrainerMeal"), "Mobile must filter custom trainer meals");
  assert.ok(
    trainerSection.includes("CURRENTLY USING: PULSEFIT DEFAULT"),
    "Mobile must surface active PulseFit Default fallback separately",
  );
});

test("Trainer Client Profile (Web) displays Active Workout & Diet Plan status including PulseFit Default details", () => {
  const runner = createHookRunner();
  const rn = createRnMock();
  const webProfileMod = compileTs(
    path.join(uiDir, "web/pages/saas/MemberProfileScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.includes("DataState")) return { DataState: createHostComponent("DataState") };
      if (id.includes("PrimaryButton")) return { PrimaryButton: createHostComponent("PrimaryButton") };
      if (id.includes("ScreenHeader")) return { ScreenHeader: createHostComponent("ScreenHeader") };
      if (id.includes("Screen")) return { Screen: createHostComponent("Screen") };
      if (id.includes("StatusBadge")) return { StatusBadge: createHostComponent("StatusBadge") };
      if (id.includes("SurfacePanel")) return { SurfacePanel: createHostComponent("SurfacePanel") };
      if (id.includes("NoticeBanner")) return { NoticeBanner: createHostComponent("NoticeBanner") };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      if (id.includes("displayNames")) return { relatedDisplayName: (v, fb) => v || fb };
      if (id.includes("formatters")) return { formatDate: (v) => String(v || "-"), initials: () => "MM", memberStatusTone: () => "success" };
      if (id.includes("AccessDeniedScreen")) return { AccessDeniedScreen: createHostComponent("AccessDeniedScreen") };
      return {};
    },
  );

  const DetailStub = ({ label, value }) => ({ type: "Detail", props: { label, value } });

  const tree = renderTree(
    runner.run(() =>
      webProfileMod.MemberProfileBodyView({
        model: {
          kind: "view1",
          props: {
            styles: {},
            fullName: "Mahesh Member",
            member: {
              id: "m1",
              first_name: "Mahesh",
              last_name: "Member",
              member_code: "MEM-01",
              status: "active",
              email: "mahesh@gym.com",
              phone: "+91 90000 00000",
              trainer_id: "t1",
              trainer_name: "Trainer Rohit",
              membership_starts_at: "2026-01-01",
              membership_ends_at: "2026-12-31",
              membership_plan_name: "Pro Annual",
              extra_data: {},
            },
            membership: { label: "Active", tone: "success" },
            isSelf: false,
            navigation: { navigate: () => {} },
            canAssignTrainer: false,
            canManageMembers: false,
            canManagePayments: false,
            isTrainer: true,
            setSelectedTrainerId: () => {},
            setPickerVisible: () => {},
            notice: null,
            updateMember: { isPending: false, error: null },
            pickerVisible: false,
            colors: colorsMod.lightThemeColors,
            trainersQuery: { isLoading: false, error: null, data: [] },
            trainers: [],
            selectedTrainerId: "t1",
            confirmAssignment: () => {},
            canViewClientPlans: true,
            canViewClientWorkouts: true,
            canViewClientDiets: true,
            clientWorkoutScheduleQuery: {
              isLoading: false,
              error: null,
              data: {
                source: "default",
                has_trainer_workouts: false,
                active_program_name: "Full Body 3x",
                today_workout_title: "Full Body Foundation Workout",
                weekly_schedule: [
                  { day: "Monday", short_day: "Mon", source: "default", is_rest_day: false, workout_title: "Full Body Foundation Workout" },
                ],
              },
            },
            clientNutritionDayQuery: {
              isLoading: false,
              error: null,
              data: {
                meal_source: "default",
                is_default_plan: true,
                matched_workout_title: "Full Body Foundation Workout",
                total_target_kcal: 1888,
                water_target_ml: 3500,
                plans: [
                  {
                    meal_plan_name: "PulseFit Full Body Foundation Plan",
                    calories_per_day: 1888,
                    water_target_ml: 3500,
                  },
                ],
              },
            },
            Detail: DetailStub,
          },
        },
      }),
    ),
  );

  const texts = collectText(tree);
  assert.ok(texts.includes("Workout & Diet Plans"));
  assert.ok(texts.includes("PulseFit Default"));
  assert.ok(texts.includes("Full Body 3x"));
  assert.ok(texts.includes("Full Body Foundation Workout"));
  assert.ok(texts.includes("PulseFit Full Body Foundation Plan"));
  assert.ok(texts.some((t) => t.includes("1,888 kcal")));
});

test("Trainer Dashboard (Web) displays Custom vs PulseFit Default status per client and supports workout deletion", () => {
  const runner = createHookRunner();
  const rn = createRnMock();
  const webDashMod = compileTs(
    path.join(uiDir, "web/pages/saas/TrainerDashboardScreen.tsx"),
    (id) => {
      if (id === "react") return { ...runner.runtime, default: runner.runtime };
      if (id === "react/jsx-runtime") return jsxRuntime;
      if (id === "react-native") return rn;
      if (id === "@expo/vector-icons") return { Ionicons: createHostComponent("Ionicons") };
      if (id.includes("DataState")) return { DataState: createHostComponent("DataState") };
      if (id.includes("MetricCard")) return { MetricCard: createHostComponent("MetricCard") };
      if (id.includes("QuickAction")) return { QuickAction: createHostComponent("QuickAction") };
      if (id.includes("SectionHeader")) return { SectionHeader: createHostComponent("SectionHeader") };
      if (id.includes("SurfacePanel")) return { SurfacePanel: createHostComponent("SurfacePanel") };
      if (id.includes("PulseDashboardLayout")) return { PulseDashboardLayout: createHostComponent("PulseDashboardLayout") };
      if (id.includes("services/api/client")) return { getApiErrorMessage: () => "" };
      if (id.includes("formatters")) return { formatDate: (v) => String(v || "-"), initials: () => "MM" };
      return {};
    },
  );

  const deletedWorkouts = [];
  const tree = renderTree(
    runner.run(() =>
      webDashMod.TrainerDashboardScreenView({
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
            assignedMemberCount: 2,
            activeMemberCount: 2,
            workoutPlanCount: 1,
            dietPlanCount: 0,
            todayAttendance: 1,
            completedSessions: 1,
            navigation: { navigate: () => {} },
            assignedMembers: [
              { id: "m1", first_name: "Mahesh", last_name: "One", member_code: "M1", status: "active", membership_ends_at: "2026-12-31" },
              { id: "m2", first_name: "Aarav", last_name: "Two", member_code: "M2", status: "active", membership_ends_at: "2026-12-31" },
            ],
            workoutPlans: [
              { id: "wp1", title: "Custom Push Split", goal: "Hypertrophy", level: "Intermediate", member_id: "m2", member_name: "Aarav Two" },
            ],
            dietPlans: [],
            attendanceRecords: [],
            clientPlanStatusByMemberId: {
              m1: { hasCustomWorkout: false, customWorkoutTitle: null, hasCustomDiet: false, customDietTitle: null },
              m2: { hasCustomWorkout: true, customWorkoutTitle: "Custom Push Split", hasCustomDiet: false, customDietTitle: null },
            },
            deletingDietId: null,
            deleteDietPending: false,
            confirmDeleteDietPlan: () => {},
            deletingWorkoutId: null,
            deleteWorkoutPending: false,
            confirmDeleteWorkoutPlan: (plan) => deletedWorkouts.push(plan.id),
          },
        },
      }),
    ),
  );

  const texts = collectText(tree);
  assert.ok(texts.includes("Workout: PulseFit Default"));
  assert.ok(texts.includes("Diet: PulseFit Default"));
  assert.ok(texts.includes("Workout: Custom Push Split"));

  const deleteWorkoutBtn = findNodes(
    tree,
    (n) => n.props?.accessibilityLabel === "Delete Custom Push Split",
  )[0];
  assert.ok(deleteWorkoutBtn, "Trainer Dashboard must expose delete action on custom workout plans");
  deleteWorkoutBtn.props.onPress();
  assert.deepEqual(deletedWorkouts, ["wp1"]);
});
