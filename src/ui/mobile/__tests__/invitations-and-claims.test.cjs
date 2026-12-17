const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

function createHookRunner() {
  const states = [];
  let cursor = 0;
  let rerender = null;
  const hooks = {
    useState(initial) {
      const idx = cursor++;
      if (states.length <= idx) {
        states.push(typeof initial === "function" ? initial() : initial);
      }
      return [
        states[idx],
        (next) => {
          states[idx] = typeof next === "function" ? next(states[idx]) : next;
          if (rerender) rerender();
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
      const idx = cursor++;
      if (states.length <= idx) states.push({ current: initial });
      return states[idx];
    },
    useEffect() {},
  };
  return {
    hooks,
    run(renderFn) {
      cursor = 0;
      rerender = null;
      return renderFn();
    },
    reset() {
      states.length = 0;
      cursor = 0;
    },
  };
}

function loadTsModule(relPath, extraMocks = {}) {
  const absPath = path.resolve(ROOT, relPath);
  const source = fs.readFileSync(absPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: absPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  const origResolve = Module._resolveFilename;
  const localRequire = (req) => {
    if (Object.prototype.hasOwnProperty.call(extraMocks, req)) {
      return extraMocks[req];
    }
    if (req === "react") return extraMocks.react || React;
    if (req === "react/jsx-runtime") return require("react/jsx-runtime");
    if (req === "@expo/vector-icons") {
      return { Ionicons: (p) => React.createElement("Ionicons", p) };
    }
    if (req === "react-native") {
      const host = (name) => (p) => React.createElement(name, p, p?.children);
      return {
        StyleSheet: { create: (s) => s, hairlineWidth: 1 },
        View: host("View"),
        Text: host("Text"),
        Pressable: host("Pressable"),
        Modal: (p) => (p?.visible ? React.createElement("Modal", p, p.children) : null),
        ScrollView: host("ScrollView"),
        TextInput: host("TextInput"),
        RefreshControl: host("RefreshControl"),
        Linking: { openURL: async () => true },
        Share: { share: async () => ({ action: "sharedAction" }) },
      };
    }
    if (req.startsWith(".")) {
      const resolvedBase = path.resolve(path.dirname(absPath), req);
      for (const ext of ["", ".ts", ".tsx", ".web.tsx", ".js"]) {
        const candidate = resolvedBase + ext;
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return loadTsModule(path.relative(ROOT, candidate), extraMocks);
        }
      }
    }
    return origResolve ? require(req) : require(req);
  };

  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, localRequire, mod, absPath, path.dirname(absPath));
  return mod.exports;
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
  if (typeof node === "object") {
    if (typeof node.type === "function") {
      collectText(node.type(node.props || {}), out);
    } else if (node.props?.children !== undefined) {
      collectText(node.props.children, out);
    }
  }
  return out;
}

function findAll(node, pred, out = []) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const item of node) findAll(item, pred, out);
    return out;
  }
  if (pred(node)) out.push(node);
  if (typeof node.type === "function") {
    findAll(node.type(node.props || {}), pred, out);
  } else if (node.props?.children !== undefined) {
    findAll(node.props.children, pred, out);
  }
  return out;
}

test("1. invitationLinkCache parses bulk numbers, formats recipients, and remembers scoped codes & links", () => {
  const cacheMod = loadTsModule("src/utils/invitationLinkCache.ts");

  const phones = cacheMod.parseBulkPhoneInput("+91 98765 11111\n+91 98765 22222, +919876511111\n\n+91 98765 33333");
  assert.deepEqual(phones, ["+91 98765 11111", "+91 98765 22222", "+91 98765 33333"]);

  const namedBulk = cacheMod.parseBulkMemberLines(
    "Aarav Sharma, +91 98765 11111\n+91 98765 22222 - Priya Patel\n+919876511111\n+91 98765 33333",
  );
  assert.deepEqual(namedBulk, [
    { phone: "+91 98765 11111", invited_name: "Aarav Sharma" },
    { phone: "+91 98765 22222", invited_name: "Priya Patel" },
    { phone: "+91 98765 33333" },
  ]);

  assert.deepEqual(
    cacheMod.formatInvitationRecipient({ invited_name: "Aarav Sharma", phone: "+91 98765 11111", email: null }),
    { primary: "Aarav Sharma", secondary: "+91 98765 11111" },
  );
  assert.deepEqual(
    cacheMod.formatInvitationRecipient({ invited_name: null, phone: null, email: null }),
    { primary: "Open invitation", secondary: null },
  );

  const saved = cacheMod.rememberInvitationToken({
    invitationId: "inv-101",
    token: "secret_token_abc123",
    userId: "owner-1",
    gymId: "gym-1",
  });
  assert.equal(saved.token, "secret_token_abc123");
  assert.ok(saved.inviteUrl.includes("token=secret_token_abc123"));

  const fetched = cacheMod.getRememberedInvitationToken({
    invitationId: "inv-101",
    userId: "owner-1",
    gymId: "gym-1",
  });
  assert.equal(fetched.token, "secret_token_abc123");

  const otherGym = cacheMod.getRememberedInvitationToken({
    invitationId: "inv-101",
    userId: "owner-1",
    gymId: "gym-2",
  });
  assert.equal(otherGym, null);

  const direct = cacheMod.buildDirectShareUrls({
    gymName: "ZD Fitness",
    code: "ua62T_E49NNX",
    shareUrl: "http://localhost:8081/signup?token=ua62T_E49NNX",
    recipientName: "RARAv • 9874512630",
    phone: "9874512630",
    email: "rarav@example.com",
  });
  assert.ok(direct.whatsapp.startsWith("https://wa.me/9874512630?text="), "WhatsApp link should target member phone");
  assert.ok(direct.whatsapp.includes("ua62T_E49NNX"), "WhatsApp link should include invite code");
  assert.ok(direct.gmail.startsWith("https://mail.google.com/mail/?view=cm&fs=1"), "Gmail link should open Gmail compose");
  assert.ok(direct.gmail.includes("to=rarav%40example.com"), "Gmail link should prefill recipient email when available");
  assert.ok(direct.telegram.startsWith("https://t.me/share/url?url="), "Telegram direct share link should be generated");
  assert.ok(direct.sms.startsWith("sms:9874512630?body="), "SMS direct link should target member phone");
  assert.ok(direct.email.startsWith("mailto:rarav@example.com?subject="), "Email app mailto link should be generated");
});

test("2. Web InvitationManagementScreenView renders Single/Bulk builder cleanly and clicking history row navigates directly to MemberClaims without any popup modal", () => {
  const runner = createHookRunner();
  const fakeReact = { ...React, ...runner.hooks };
  const navCalls = [];
  const openClaimsCalls = [];

  const mockHost = (name) => (p) => React.createElement(name, p, p?.children);
  const webInvMod = loadTsModule("src/ui/web/pages/saas/InvitationManagementScreen.tsx", {
    react: fakeReact,
    "../../components/NoticeBanner": { NoticeBanner: mockHost("NoticeBanner") },
    "../../components/PrimaryButton": { PrimaryButton: mockHost("PrimaryButton") },
    "../../components/Screen": { Screen: mockHost("Screen") },
    "../../../../components/dashboard/PulseDashboardLayout": {
      PulseDashboardHeader: (p) => React.createElement("PulseDashboardHeader", p, React.createElement("Text", null, p.title)),
    },
    "../../../../components/icons/PulseSvgIcons": {
      BanSvg: mockHost("BanSvg"),
      CheckCircleSvg: mockHost("CheckCircleSvg"),
      ClockSvg: mockHost("ClockSvg"),
      MailSvg: mockHost("MailSvg"),
      SearchSvg: mockHost("SearchSvg"),
      ZapSvg: mockHost("ZapSvg"),
    },
    "../../../../services/api/client": { getApiErrorMessage: () => "Error" },
  });

  const colors = {
    background: "#000000",
    surface: "#1C1C1E",
    surfaceElevated: "#1C1C1E",
    card: "#1C1C1E",
    border: "rgba(255,255,255,0.12)",
    ink: "#FFFFFF",
    white: "#FFFFFF",
    muted: "rgba(255,255,255,0.5)",
    textSecondary: "rgba(255,255,255,0.68)",
  };

  const activeMemberInvite = {
    id: "11111111-2222-3333-4444-555555555555",
    gym_id: "gym-1",
    gym_name: "ZD Fitness",
    role: "member",
    email: null,
    phone: "+91 98765 43210",
    invited_name: "Aarav Sharma",
    invitation_type: "existing_member",
    status: "active",
    expires_at: "2026-12-21T10:00:00Z",
    created_at: "2026-12-14T10:00:00Z",
    use_count: 0,
    max_uses: 1,
    created_by: "owner-1",
    used_at: null,
    used_by: null,
    token: null,
  };

  const makeModel = (overrides = {}) => ({
    kind: "view1",
    props: {
      user: { id: "owner-1", gym_id: "gym-1", gym_name: "ZD Fitness", role: "gym_owner" },
      historyInputRef: { current: null },
      navigation: { navigate: (route, params) => navCalls.push({ route, params }) },
      InviteStat: (p) => webInvMod.InviteStatView({ model: { kind: "view1", props: p } }),
      InvitationRow: (p) => webInvMod.InvitationRowView({ model: { kind: "view1", props: { ...p, labels: { member: "Member" } } } }),
      invitations: { data: [activeMemberInvite], isLoading: false, error: null, refetch: () => {} },
      colors,
      historyFilter: "all",
      setHistoryFilter: () => {},
      activeCount: 1,
      usedCount: 0,
      revokedCount: 0,
      hours: "168",
      roles: ["member", "trainer", "receptionist"],
      setRole: () => {},
      role: "member",
      labels: { member: "Member", trainer: "Trainer", receptionist: "Receptionist" },
      email: "",
      setEmail: () => {},
      setHours: () => {},
      createInvitation: { isPending: false, error: null },
      issue: () => {},
      createdToken: null,
      createdInviteUrl: null,
      historySearch: "",
      setHistorySearch: () => {},
      revokeInvitation: { isPending: false, error: null, mutate: () => {} },
      history: [activeMemberInvite],
      existingPhone: "",
      setExistingPhone: () => {},
      existingName: "",
      setExistingName: () => {},
      bulkMode: false,
      setBulkMode: () => {},
      bulkPhones: "",
      setBulkPhones: () => {},
      bulkDraftPhone: "",
      setBulkDraftPhone: () => {},
      bulkDraftName: "",
      setBulkDraftName: () => {},
      bulkMembers: [],
      bulkDraftError: null,
      addBulkMember: () => {},
      removeBulkMember: () => {},
      clearBulkMembers: () => {},
      importBulkText: () => {},
      parsedBulkPhones: [],
      bulkResults: null,
      createExistingMember: { isPending: false, error: null },
      bulkCreateExistingMembers: { isPending: false, error: null },
      openInviteInMemberClaims: (inv) => {
        openClaimsCalls.push(inv.id);
        navCalls.push({ route: "MemberClaims", params: { invitationId: inv.id } });
      },
      resolveInviteCredentials: () => ({
        code: "LIVE_CODE_XYZ",
        shareUrl: "https://pulsefit.app/signup?token=LIVE_CODE_XYZ",
        isLiveToken: true,
        referenceCode: "PLV-MEM-111111",
      }),
      ...overrides,
    },
  });

  // Render default Single Member state
  let tree = runner.run(() => webInvMod.InvitationManagementScreenView({ model: makeModel() }));
  let texts = collectText(tree);
  assert.ok(texts.includes("Single Member"), "Clean Single Member tab label must render");
  assert.ok(texts.includes("Bulk Numbers"), "Clean Bulk Numbers tab label must render");
  assert.ok(!texts.includes("Single Member (10-15s)"), "Confusing (10-15s) jargon must be removed");
  assert.ok(texts.includes("Aarav Sharma • +91 98765 43210"), "History row should show real member name and phone");
  assert.equal(
    findAll(tree, (n) => n?.type === "Modal").length,
    0,
    "Invitation popup modal must be completely removed",
  );

  // Click member row in Invitation History -> directly opens MemberClaims page
  const rowBtn = findAll(tree, (n) => n.props?.accessibilityLabel === "Open Member invitation for Aarav Sharma")[0];
  assert.ok(rowBtn, "Invitation history row must be clickable");
  rowBtn.props.onPress();
  assert.deepEqual(openClaimsCalls, [activeMemberInvite.id]);
  assert.equal(navCalls.at(-1).route, "MemberClaims");

  // Render Bulk Numbers mode with 2 queued members (Mobile Number + Name)
  const addedCalls = [];
  const removedCalls = [];
  tree = runner.run(() =>
    webInvMod.InvitationManagementScreenView({
      model: makeModel({
        bulkMode: true,
        bulkDraftPhone: "+91 98765 33333",
        bulkDraftName: "Rohan Verma",
        addBulkMember: () => addedCalls.push("added"),
        removeBulkMember: (id) => removedCalls.push(id),
        bulkMembers: [
          { id: "m1", phone: "+91 98765 11111", invited_name: "Aarav Sharma" },
          { id: "m2", phone: "+91 98765 22222", invited_name: "Priya Patel" },
        ],
        parsedBulkPhones: ["+91 98765 11111", "+91 98765 22222"],
      }),
    }),
  );
  texts = collectText(tree);
  assert.ok(texts.includes("Member Mobile Number"), "Bulk mode must show Member Mobile Number input");
  assert.ok(texts.includes("Member Name"), "Bulk mode must show Member Name input");
  assert.ok(texts.includes("Add Member to List"), "Bulk mode must show Add Member to List button");
  assert.ok(texts.includes("2 members"), "Bulk mode must show queued members badge");
  assert.ok(texts.includes("Aarav Sharma"), "Queued member name must appear in bulk list");
  assert.ok(texts.includes("Priya Patel"), "Second queued member name must appear in bulk list");
  assert.ok(texts.includes("Send 3 Bulk Invitations"), "Bulk submit CTA should reflect queued + draft count");

  const addBtn = findAll(tree, (n) => n.props?.accessibilityLabel === "Add member to bulk list")[0];
  assert.ok(addBtn);
  addBtn.props.onPress();
  assert.deepEqual(addedCalls, ["added"]);

  const removeBtn = findAll(tree, (n) => n.props?.accessibilityLabel === "Remove Priya Patel")[0];
  assert.ok(removeBtn);
  removeBtn.props.onPress();
  assert.deepEqual(removedCalls, ["m2"]);
});

test("3. Web ExistingMemberClaimsScreenView renders Back to Invitations, INVITATION CODE & SHAREABLE LINK with Copy Code/Copy Link/Share, Rejected tab, search, and clickable stat cards", () => {
  const runner = createHookRunner();
  const fakeReact = { ...React, ...runner.hooks };
  const mockHost = (name) => (p) => React.createElement(name, p, p?.children);
  const claimsMod = loadTsModule("src/ui/web/pages/ExistingMemberClaimsScreenView.web.tsx", {
    react: fakeReact,
    "../components/NoticeBanner": { NoticeBanner: mockHost("NoticeBanner") },
    "../components/Screen": { Screen: mockHost("Screen") },
    "../../../components/StatusBadge": { StatusBadge: (p) => React.createElement("Text", null, p.label) },
    "../../../components/dashboard/PulseDashboardLayout": {
      PulseDashboardHeader: (p) => React.createElement("PulseDashboardHeader", p, React.createElement("Text", null, p.title)),
    },
  });

  const filterCalls = [];
  let wentBack = false;

  const colors = {
    background: "#000000",
    surface: "#1C1C1E",
    card: "#1C1C1E",
    border: "rgba(255,255,255,0.12)",
    ink: "#FFFFFF",
    muted: "rgba(255,255,255,0.5)",
    textSecondary: "rgba(255,255,255,0.7)",
  };

  const sampleCode = "Jq8a3cyVRA6z5cmIF_u27vRDLS_jrdSKrNj29mQjonQ";
  const sampleUrl = `http://localhost:8081/signup?token=${sampleCode}`;

  const makeClaimsModel = (filterValue) => ({
    kind: "view1",
    props: {
      colors,
      gymDisplayName: "ZD Fitness",
      filter: filterValue,
      setFilter: (f) => filterCalls.push(f),
      search: "",
      setSearch: () => {},
      shareableInvitations: [
        {
          id: "inv-1",
          recipientLabel: "Akshay",
          secondaryLabel: "9890739710",
          status: "active",
          expiresAt: "2026-12-21T10:00:00Z",
          code: sampleCode,
          shareUrl: sampleUrl,
          isLiveToken: true,
          referenceCode: "PLV-MEM-INV1",
        },
      ],
      totalShareableInvitations: 1,
      resolveClaimInvite: () => ({
        invitationId: "inv-1",
        code: sampleCode,
        shareUrl: sampleUrl,
        isLiveToken: true,
        referenceCode: "PLV-MEM-INV1",
      }),
      reissueInvitation: { isPending: false, mutate: () => {} },
      claims: [
        {
          id: "claim-1",
          invitation_id: "inv-1",
          claimed_name: "Aarav Sharma",
          claimed_phone: "+91 98765 43210",
          claimed_email: "aarav@example.com",
          membership_plan_name: "Annual Gold",
          original_join_date: "2026-01-10",
          claimed_expiry_date: "2027-01-10",
          amount_paid_cents: 120000,
          currency: "INR",
          has_receipt: true,
          status: "pending_review",
        },
      ],
      claimsQuery: { isLoading: false, isFetching: false, refetch: () => {} },
      invitationsQuery: { isLoading: false, isFetching: false, refetch: () => {} },
      stats: { pending: 1, clarification: 0, approved: 2, rejected: 1 },
      activeModal: null,
      approveDraft: { planId: "", joinDate: "", expiryDate: "", amountDollars: "0.00" },
      setApproveDraft: () => {},
      clarificationText: "",
      setClarificationText: () => {},
      rejectionText: "",
      setRejectionText: () => {},
      plans: [],
      openApproveModal: () => {},
      openClarifyModal: () => {},
      openRejectModal: () => {},
      closeModal: () => {},
      confirmApprove: () => {},
      confirmClarify: () => {},
      confirmReject: () => {},
      reviewMutation: { isPending: false },
      notice: null,
      noticeTone: "success",
      navigation: { navigate: () => {} },
      goBackToInvitations: () => {
        wentBack = true;
      },
    },
  });

  // 1. Default Pending Review tab shows Invitation Code tab on the right side of the tab bar
  let tree = runner.run(() =>
    claimsMod.ExistingMemberClaimsScreenView({ model: makeClaimsModel("pending_review") }),
  );
  let texts = collectText(tree);
  assert.ok(texts.includes("Member Claims"));
  assert.ok(texts.includes("Back to Invitations"));
  assert.ok(texts.includes("Invitation Code"), "Invitation Code tab must appear on the right side of the filter tabs");
  assert.ok(texts.includes("Rejected"), "Rejected filter tab must be available on Member Claims page");
  assert.ok(texts.includes("Aarav Sharma"));

  const backBtn = findAll(tree, (n) => n.props?.accessibilityLabel === "Back to Invitations")[0];
  assert.ok(backBtn);
  backBtn.props.onPress();
  assert.equal(wentBack, true);

  const tabs = findAll(tree, (n) => n.props?.accessibilityRole === "tab");
  const tabLabels = tabs.map((t) => collectText(t).join(" "));
  assert.ok(
    tabLabels[tabLabels.length - 1].includes("Invitation Code"),
    `Expected Invitation Code to be the rightmost tab, got: ${JSON.stringify(tabLabels)}`,
  );

  tabs[tabs.length - 1].props.onPress();
  assert.deepEqual(filterCalls, ["invitation_codes"]);

  // 2. Invitation Code tab shows member name, phone, code, link & direct share channels
  tree = runner.run(() =>
    claimsMod.ExistingMemberClaimsScreenView({ model: makeClaimsModel("invitation_codes") }),
  );
  texts = collectText(tree);
  assert.ok(texts.includes("INVITATION CODE & SHAREABLE LINK"), "Must display INVITATION CODE & SHAREABLE LINK header");
  assert.ok(texts.includes("Akshay • 9890739710"), "Must display member name and phone pill");
  assert.ok(texts.includes(sampleCode), "Must display the invitation code");
  assert.ok(texts.includes(sampleUrl), "Must display the shareable link");
  assert.ok(texts.includes("Copy Code"), "Must show Copy Code button");
  assert.ok(texts.includes("Copy Link"), "Must show Copy Link button");
  assert.ok(texts.includes("Share"), "Must show Share button");
  assert.ok(texts.includes("WhatsApp"), "Must show direct WhatsApp share button");
  assert.ok(texts.includes("Gmail"), "Must show direct Gmail share button");
  assert.ok(texts.includes("Telegram"), "Must show direct Telegram share button");
  assert.ok(texts.includes("SMS"), "Must show direct SMS share button");
  assert.ok(texts.includes("Email App"), "Must show direct Email App share button");
});

test("4. ExistingMemberClaimsScreen controller exposes ONLY active non-expired member invitations in Invitation Code tab", () => {
  const runner = createHookRunner();
  const fakeReact = { ...React, ...runner.hooks };
  const now = Date.now();
  const futureIso = new Date(now + 86400_000).toISOString();
  const pastIso = new Date(now - 86400_000).toISOString();

  const serverInvites = [
    {
      id: "inv-active",
      role: "member",
      invited_name: "Akshay",
      phone: "9890739710",
      email: null,
      status: "active",
      expires_at: futureIso,
      token: "ACTIVE_TOKEN_1",
    },
    {
      id: "inv-used",
      role: "member",
      invited_name: "Used Member",
      phone: "9999999991",
      email: null,
      status: "used",
      expires_at: futureIso,
      token: "USED_TOKEN_2",
    },
    {
      id: "inv-revoked",
      role: "member",
      invited_name: "Revoked Member",
      phone: "9999999992",
      email: null,
      status: "revoked",
      expires_at: futureIso,
      token: "REVOKED_TOKEN_3",
    },
    {
      id: "inv-expired",
      role: "member",
      invited_name: "Expired Member",
      phone: "9999999993",
      email: null,
      status: "active",
      expires_at: pastIso,
      token: "EXPIRED_TOKEN_4",
    },
    {
      id: "inv-trainer",
      role: "trainer",
      invited_name: "Coach Rohit",
      phone: null,
      email: "rohit@gym.com",
      status: "active",
      expires_at: futureIso,
      token: "TRAINER_TOKEN_5",
    },
  ];

  const ctrlMod = loadTsModule("src/screens/saas/ExistingMemberClaimsScreen.tsx", {
    react: fakeReact,
    "@react-navigation/native": {
      useNavigation: () => ({ navigate: () => {}, canGoBack: () => false }),
      useRoute: () => ({ params: {} }),
    },
    "@tanstack/react-query": {
      useQueryClient: () => ({ invalidateQueries: async () => {} }),
      useMutation: () => ({ mutate: () => {}, isPending: false }),
      useQuery: ({ queryKey }) => {
        if (queryKey[0] === "invitations") return { data: serverInvites, isLoading: false, isFetching: false, refetch: async () => {} };
        return { data: [], isLoading: false, isFetching: false, refetch: async () => {} };
      },
    },
    "./ExistingMemberClaimsScreen.presentation": { ExistingMemberClaimsScreenView: () => null },
    "./ExistingMemberClaimsScreen.styles": { createClaimsStyles: () => ({}) },
    "../../services/api/operations": { membershipPlansApi: { list: async () => [] } },
    "../../services/api/invitations": { invitationApi: { list: async () => [], reissue: async () => ({}) } },
    "../../services/api/existingMemberOnboarding": {
      existingMemberOnboardingApi: { listClaims: async () => [], reviewClaim: async () => ({}) },
    },
    "../../services/api/client": { getApiErrorMessage: () => "Error" },
    "../../store/useAuthStore": {
      useAuthStore: (sel) => sel({ user: { id: "owner-1", gym_id: "gym-1", gym_name: "ZD Fitness" } }),
    },
    "../../theme/AppThemeProvider": { useAppTheme: () => ({ colors: {} }) },
  });

  const model = runner.run(() => ctrlMod.useExistingMemberClaimsScreenPresentation());
  const listedIds = model.props.shareableInvitations.map((i) => i.id);
  assert.deepEqual(listedIds, ["inv-active"], "Only active non-expired member invitations may appear in Invitation Code tab");
  assert.equal(model.props.resolveClaimInvite({ invitation_id: "inv-used" }), null, "Used invitations must not display active invitation code box");
  assert.ok(model.props.resolveClaimInvite({ invitation_id: "inv-active" }), "Active invitation should still resolve");
});
