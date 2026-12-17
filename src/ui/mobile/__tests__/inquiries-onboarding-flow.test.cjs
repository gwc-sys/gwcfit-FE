const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..", "..", "..", "..");

test("1. GymInquiriesScreen controller wires Inquiry Detail, auto-filled Invitations redirect, direct invite, and Member Claims jump", () => {
  const src = fs.readFileSync(
    path.resolve(ROOT, "src/screens/saas/GymInquiriesScreen.tsx"),
    "utf8"
  );

  assert.ok(src.includes("selectedInquiryId"), "Controller must track selected inquiry for detail page");
  assert.ok(src.includes("openInvitationsForInquiry"), "Controller must expose openInvitationsForInquiry");
  assert.ok(src.includes("prefillPhone"), "Redirect to Invitations must pass prefillPhone");
  assert.ok(src.includes("prefillName"), "Redirect to Invitations must pass prefillName");
  assert.ok(src.includes("openMemberClaimsForInquiry"), "Controller must expose openMemberClaimsForInquiry");
  assert.ok(src.includes("sendDirectInvite"), "Controller must expose direct join link creation");
  assert.ok(
    src.includes('queryKey: ["member-inquiries"]') &&
      src.includes('queryKey: ["existing-member-claims"]'),
    "Direct invite must invalidate member-inquiries and existing-member-claims"
  );
});

test("2. InvitationManagementScreen controller reads inquiry prefill route params and syncs member-inquiries on create", () => {
  const src = fs.readFileSync(
    path.resolve(ROOT, "src/screens/saas/InvitationManagementScreen.tsx"),
    "utf8"
  );

  assert.ok(src.includes("useRoute"), "InvitationManagementScreen must read route params");
  assert.ok(src.includes("routeParams.prefillPhone"), "Must auto-fill mobile number from route params");
  assert.ok(src.includes("routeParams.prefillName"), "Must auto-fill member name from route params");
  assert.ok(src.includes("prefillInquiryContext"), "Must expose inquiry prefill banner context");
  assert.ok(
    src.includes('invalidateQueries({ queryKey: ["member-inquiries"] })'),
    "Creating invitation must refresh Inquiries status"
  );
  assert.ok(
    src.includes('invalidateQueries({ queryKey: ["existing-member-claims"] })'),
    "Creating invitation must refresh Member Claims"
  );
});

test("3. ExistingMemberClaimsScreen supports searchQuery/initialTab from Inquiries and invalidates Inquiries on approval", () => {
  const src = fs.readFileSync(
    path.resolve(ROOT, "src/screens/saas/ExistingMemberClaimsScreen.tsx"),
    "utf8"
  );

  assert.ok(src.includes("routeParams.searchQuery"), "MemberClaims must accept searchQuery param");
  assert.ok(src.includes("routeParams.initialTab"), "MemberClaims must accept initialTab param");
  assert.ok(
    src.includes('invalidateQueries({ queryKey: ["member-inquiries"] })'),
    "Approving or reviewing claim must refresh Inquiries join status"
  );
});

test("4. Web & Mobile GymInquiriesScreen views open Inquiry Detail on click and display Invitation Sent & Member Joined badges", () => {
  const webSrc = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/pages/saas/GymInquiriesScreen.tsx"),
    "utf8"
  );
  const mobileSrc = fs.readFileSync(
    path.resolve(ROOT, "src/ui/mobile/screens/saas/GymInquiriesScreen.tsx"),
    "utf8"
  );
  const webInvSrc = fs.readFileSync(
    path.resolve(ROOT, "src/ui/web/pages/saas/InvitationManagementScreen.tsx"),
    "utf8"
  );

  assert.ok(webSrc.includes("Back to Inquiries"), "Web Inquiries must render dedicated Inquiry Detail view");
  assert.ok(webSrc.includes("Open Invitations (Auto-Fill Name & Mobile)"), "Web Inquiry Detail must redirect to auto-filled Invitations");
  assert.ok(webSrc.includes("Invitation Sent"), "Web Inquiries must show Invitation Sent status");
  assert.ok(webSrc.includes("Member Joined"), "Web Inquiries must show Member Joined status");
  assert.ok(webSrc.includes("totals.joined"), "Converted Members KPI must use real joined count");

  assert.ok(mobileSrc.includes("Back to Inquiries"), "Mobile Inquiries must render Inquiry Detail view");
  assert.ok(mobileSrc.includes("Send Join Link (Auto-Fill Invitations)"), "Mobile Inquiry Detail must redirect to Invitations");
  assert.ok(mobileSrc.includes("Invitation Sent"), "Mobile Inquiries must show Invitation Sent badge");
  assert.ok(mobileSrc.includes("Joined"), "Mobile Inquiries must show Joined badge");

  assert.ok(webInvSrc.includes("Pre-filled from Inquiry:"), "Web Invitations must display prefill banner");
  assert.ok(webInvSrc.includes("View in Member Claims"), "Web Invitations must link created invite to Member Claims");
});
