const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

function loadTsModule(relPath) {
  const fullPath = path.resolve(ROOT, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  });

  const mod = new Module(fullPath, module);
  mod.filename = fullPath;
  mod.paths = Module._nodeModulePaths(path.dirname(fullPath));

  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request.startsWith(".") && parent && parent.filename.startsWith(ROOT)) {
      const candidate = path.resolve(path.dirname(parent.filename), request);
      for (const ext of [".ts", ".tsx"]) {
        if (fs.existsSync(candidate + ext)) {
          return loadTsModule(path.relative(ROOT, candidate + ext));
        }
      }
    }
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    mod._compile(outputText, fullPath);
  } finally {
    Module._load = originalLoad;
  }
  return mod.exports;
}

test("1. resolvePlanAccessState locks pending-approval members to member_activation_only and unlocks once active", () => {
  const { resolvePlanAccessState, normalizePlanRestrictionReason } = loadTsModule(
    "src/utils/planAccess.ts"
  );

  assert.equal(normalizePlanRestrictionReason("member_pending_approval"), "member_pending_approval");

  const pendingUser = {
    id: "u1",
    gym_id: "g1",
    email: "new@example.com",
    full_name: "New Member",
    role: "member",
    permissions: [],
    access_restricted: true,
    restriction_reason: "member_pending_approval",
    plan_expiry_date: null,
  };

  // Locked before membership snapshot loads
  const lockedFromServer = resolvePlanAccessState({ user: pendingUser, memberMembership: null });
  assert.equal(lockedFromServer.isRestricted, true);
  assert.equal(lockedFromServer.mode, "member_activation_only");
  assert.equal(lockedFromServer.reason, "member_pending_approval");
  assert.equal(lockedFromServer.title, "Account Pending Activation");
  assert.equal(lockedFromServer.disabledModules.length, 5);

  // Locked when live membership reports pending_payment
  const lockedFromLive = resolvePlanAccessState({
    user: { ...pendingUser, access_restricted: false, restriction_reason: null },
    memberMembership: { status: "pending_payment", expiry_date: null, days_remaining: 0 },
  });
  assert.equal(lockedFromLive.isRestricted, true);
  assert.equal(lockedFromLive.reason, "member_pending_approval");

  // Unlocks immediately once Gym Owner / Receptionist approves and sets active dates
  const unlocked = resolvePlanAccessState({
    user: { ...pendingUser, access_restricted: false, restriction_reason: null },
    memberMembership: { status: "active", expiry_date: "2027-03-15", days_remaining: 90 },
  });
  assert.equal(unlocked.isRestricted, false);
  assert.equal(unlocked.mode, "none");
});

test("2. Web & Mobile InvitationSignUpScreen hide manual member date/dollar inputs and show read-only Plan & Activation Summary", () => {
  const webSrc = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/pages/auth/InvitationSignUpScreen.tsx"),
    "utf8"
  );
  const mobileSrc = fs.readFileSync(
    path.resolve(ROOT, "src/ui/mobile/screens/auth/InvitationSignUpScreen.tsx"),
    "utf8"
  );

  for (const [label, src] of [
    ["Web", webSrc],
    ["Mobile", mobileSrc],
  ]) {
    assert.ok(
      !src.includes("Original Joining Date (YYYY-MM-DD)"),
      `${label} InvitationSignUpScreen must not let member manually type Original Joining Date`
    );
    assert.ok(
      !src.includes("Current Expiry Date (YYYY-MM-DD)"),
      `${label} InvitationSignUpScreen must not let member manually type Current Expiry Date`
    );
    assert.ok(
      !src.includes("Amount Already Paid ($ if known)"),
      `${label} InvitationSignUpScreen must not show manual dollar amount input`
    );
    assert.ok(
      src.includes("Membership Plan &amp; Activation Summary"),
      `${label} InvitationSignUpScreen must show read-only Membership Plan & Activation Summary`
    );
    assert.ok(
      src.includes("Create Account & Request Approval"),
      `${label} InvitationSignUpScreen must use approval-aware submit button`
    );
  }
});

test("3. ExistingMemberClaimsScreen auto-recalculates end date when owner/reception changes plan or start date", () => {
  const claimsCtrl = fs.readFileSync(
    path.resolve(ROOT, "src/screens/saas/ExistingMemberClaimsScreen.tsx"),
    "utf8"
  );
  const claimsWeb = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/pages/ExistingMemberClaimsScreenView.web.tsx"),
    "utf8"
  );

  assert.ok(claimsCtrl.includes("computeEndDateForPlan"), "Controller must auto-calculate end date from plan duration");
  assert.ok(claimsCtrl.includes("updateApproveDraft"), "Controller must recalc expiry when plan or start date changes");
  assert.ok(claimsWeb.includes("Membership Start Date"), "Approve modal must label Start Date cleanly");
  assert.ok(claimsWeb.includes("Tomorrow"), "Approve modal must include Today / Tomorrow quick start-date buttons");
});
